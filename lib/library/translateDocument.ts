import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { config } from "@/lib/config";
import { runWithFallback } from "@/lib/ai/orchestrate";
import { batchTranslatePrompt } from "@/lib/ai/prompts";
import { translatePage } from "@/lib/ai/tasks";
import { renderPageImages } from "@/lib/pdf/renderPageImages";
import type { ExtractedPage } from "@/lib/pdf/extractPages";
import { appendSections, getDocumentPages, getSourcePdfPath, updateDocumentStatus } from "@/lib/library/store";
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

export function parseBatchResponse(raw: string, expectedPages: number[]): ParsedSection[] | null {
  const blocks = raw
    .split("===SECTION===")
    .map((s) => s.trim())
    .filter(Boolean);
  if (blocks.length === 0) return null;

  const sections: ParsedSection[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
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

async function translateChunk(pages: ExtractedPage[], images: Map<number, string>): Promise<Section[]> {
  const prompt = batchTranslatePrompt(pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })));
  const imageDataUrls = pages
    .map((p) => images.get(p.pageNumber))
    .filter((url): url is string => Boolean(url));
  const result = await runWithFallback(prompt, imageDataUrls);

  const expectedPages = pages.map((p) => p.pageNumber);
  const truncated =
    result.provider === "openai" && result.finishReason !== undefined && result.finishReason !== "stop";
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
      const outcome = await translatePage(page.text, "auto", images.get(page.pageNumber));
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

export async function translateDocument(docId: string): Promise<void> {
  const pages = (await getDocumentPages(docId)).filter((p) => !p.scanned);
  if (pages.length === 0) {
    await updateDocumentStatus(docId, "ready");
    return;
  }

  const chunks = chunkPages(pages, config.libraryChunkMaxChars);
  const pdfBuffer = await readFile(getSourcePdfPath(docId));

  for (const chunk of chunks) {
    const pageNumbers = chunk.map((p) => p.pageNumber);
    let images = new Map<number, string>();
    try {
      images = await renderPageImages(pdfBuffer, pageNumbers);
    } catch {
      // Page images are only used to detect color/underline emphasis for
      // bolding — not required for translation itself, so degrade gracefully.
    }

    try {
      const sections = await translateChunk(chunk, images);
      await appendSections(docId, sections);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const errorSections: Section[] = chunk.map((page) => ({
        id: randomUUID(),
        pages: [page.pageNumber],
        translatedText: `이 페이지 번역에 실패했습니다: ${message}`,
        translateMeta: { provider: "openai", model: "-", durationMs: 0, fellBack: false },
      }));
      await appendSections(docId, errorSections);
    }
  }

  await updateDocumentStatus(docId, "ready");
}
