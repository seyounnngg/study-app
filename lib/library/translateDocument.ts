import { randomUUID } from "node:crypto";
import { config } from "@/lib/config";
import { runWithFallback } from "@/lib/ai/orchestrate";
import { batchTranslatePrompt } from "@/lib/ai/prompts";
import { translatePage } from "@/lib/ai/tasks";
import type { ExtractedPage } from "@/lib/pdf/extractPages";
import { explainSectionsBatch } from "@/lib/library/explainSections";
import { appendSections, getDocumentPages, updateDocumentStatus } from "@/lib/library/store";
import type { Section } from "@/lib/library/types";

export function chunkPages(pages: ExtractedPage[], maxChars: number): ExtractedPage[][] {
  const chunks: ExtractedPage[][] = [];
  let current: ExtractedPage[] = [];
  let currentChars = 0;

  for (const page of pages) {
    if (current.length > 0 && currentChars + page.text.length > maxChars) {
      chunks.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(page);
    currentChars += page.text.length;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

interface ParsedSection {
  pages: number[];
  title?: string;
  translatedText: string;
}

// Some providers (Gemini) indent the whole block uniformly, which would
// otherwise stop TITLE:/body lines from matching at the start of a line.
// The block's own leading `.trim()` (below) already strips that shift from
// line 0 (PAGES:) alone, so only lines *after* it need dedenting here —
// computing the shared minimum indent and stripping just that (rather than
// all leading whitespace from every line) removes a uniform provider-added
// shift while keeping nested bullets nested, since a sub-bullet's *extra*
// indentation relative to its parent survives.
function dedentBody(lines: string[]): string[] {
  if (lines.length <= 1) return lines;
  const body = lines.slice(1);
  const indents = body.filter((l) => l.trim().length > 0).map((l) => l.match(/^[ \t]*/)?.[0].length ?? 0);
  const minIndent = indents.length > 0 ? Math.min(...indents) : 0;
  return [lines[0], ...body.map((l) => l.slice(minIndent))];
}

export function parseBatchResponse(raw: string, expectedPages: number[]): ParsedSection[] | null {
  const blocks = raw
    .split("===SECTION===")
    .map((s) => s.trim())
    .filter(Boolean);
  if (blocks.length === 0) return null;

  const sections: ParsedSection[] = [];
  for (const block of blocks) {
    const lines = dedentBody(block.split("\n"));
    const pagesMatch = lines[0]?.match(/^PAGES:\s*(.+)$/i);
    if (!pagesMatch) return null;

    const pages = pagesMatch[1]
      .split(",")
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n));
    if (pages.length === 0) return null;

    let bodyStart = 1;
    let title: string | undefined;
    const titleMatch = lines[1]?.match(/^TITLE:\s*(.*)$/i);
    if (titleMatch) {
      // Titles render as plain text (not through the markdown renderer), so
      // strip any stray markdown emphasis the model adds despite instructions.
      const cleaned = titleMatch[1].trim().replace(/^\*{1,2}(.+?)\*{1,2}$/, "$1");
      title = cleaned || undefined;
      bodyStart = 2;
    }

    const translatedText = lines.slice(bodyStart).join("\n").trim();
    if (!translatedText) return null;

    sections.push({ pages, title, translatedText });
  }

  const covered = new Set(sections.flatMap((s) => s.pages));
  const missing = expectedPages.some((p) => !covered.has(p));
  if (missing) return null;

  return sections;
}

async function translateChunk(pages: ExtractedPage[], geminiApiKeys: string[]): Promise<Section[]> {
  const prompt = batchTranslatePrompt(pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })));
  const result = await runWithFallback(prompt, undefined, geminiApiKeys);

  const expectedPages = pages.map((p) => p.pageNumber);
  const truncated =
    (result.provider === "openai" || result.provider === "gemini") &&
    result.finishReason !== undefined &&
    result.finishReason !== "stop";
  const parsed = truncated ? null : parseBatchResponse(result.text, expectedPages);

  if (parsed) {
    return parsed.map((section) => ({
      id: randomUUID(),
      pages: section.pages,
      title: section.title,
      translatedText: section.translatedText,
      translateMeta: {
        provider: result.provider,
        model: result.model,
        durationMs: result.durationMs,
        fellBack: result.fellBack,
        fallbackReason: result.fallbackReason,
      },
    }));
  }

  // Malformed or truncated batch output: fall back to translating this
  // chunk's pages individually so we never silently drop content.
  return Promise.all(
    pages.map(async (page): Promise<Section> => {
      const outcome = await translatePage(page.text, "auto", geminiApiKeys);
      if (outcome.mode !== "single") {
        throw new Error("translatePage returned a compare outcome for mode 'auto'");
      }
      const result = outcome.result;
      return {
        id: randomUUID(),
        pages: [page.pageNumber],
        translatedText: result.text,
        translateMeta: {
          provider: result.provider,
          model: result.model,
          durationMs: result.durationMs,
          fellBack: result.fellBack,
          fallbackReason: result.fallbackReason,
        },
      };
    }),
  );
}

// Re-translates just one existing section's pages and returns a single
// replacement section — if the model splits them into several sections this
// time, they're merged back so one block stays one block.
export async function retranslateSection(docId: string, sectionPages: number[], originalTitle?: string): Promise<Section> {
  const wanted = new Set(sectionPages);
  const pages = (await getDocumentPages(docId)).filter((p) => wanted.has(p.pageNumber) && !p.scanned);
  if (pages.length === 0) throw new Error("다시 번역할 수 있는 텍스트가 없습니다.");

  const sections = await translateChunk(pages, [config.geminiApiKeyTranslateA, config.geminiApiKeyTranslateB]);
  if (sections.length === 1) return sections[0];
  return {
    ...sections[0],
    pages: sections.flatMap((sec) => sec.pages),
    title: originalTitle ?? sections[0].title,
    translatedText: sections.map((sec) => sec.translatedText).join("\n\n"),
  };
}

export async function translateDocument(docId: string): Promise<void> {
  const pages = (await getDocumentPages(docId)).filter((p) => !p.scanned);
  if (pages.length === 0) {
    await updateDocumentStatus(docId, "ready");
    return;
  }

  const chunks = chunkPages(pages, config.libraryChunkMaxChars);
  // Two Gemini projects, each chunk tries both (order alternated per chunk
  // so load still spreads evenly under sustained use) before ever paying
  // for OpenAI — a single project hitting its free-tier rate limit doesn't
  // mean the other one is out too.
  const translateKeyPair = [config.geminiApiKeyTranslateA, config.geminiApiKeyTranslateB];

  // Each chunk's easy explanations are made in one batched request on the
  // EXPLAIN keys while the next chunk translates on the TRANSLATE keys.
  const explainJobs: Promise<void>[] = [];

  for (const [i, chunk] of chunks.entries()) {
    try {
      const keysForChunk = i % 2 === 0 ? translateKeyPair : [...translateKeyPair].reverse();
      const sections = await translateChunk(chunk, keysForChunk);
      await appendSections(docId, sections);
      explainJobs.push(
        explainSectionsBatch(docId, sections).catch((err) =>
          console.error(`[library] batch explain failed for ${docId}:`, err),
        ),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const errorSections: Section[] = chunk.map((page) => ({
        id: randomUUID(),
        pages: [page.pageNumber],
        translatedText: `이 페이지 번역에 실패했습니다: ${message}`,
        translateMeta: { provider: "gemini", model: "-", durationMs: 0, fellBack: false },
      }));
      await appendSections(docId, errorSections);
    }
  }

  await Promise.all(explainJobs);
  await updateDocumentStatus(docId, "ready");
}
