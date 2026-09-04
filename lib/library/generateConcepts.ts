import { randomUUID } from "node:crypto";
import { runWithFallback } from "@/lib/ai/orchestrate";
import { conceptsPrompt } from "@/lib/ai/prompts";
import { config } from "@/lib/config";
import { getDocument, saveDocumentConcepts } from "@/lib/library/store";
import type { Concept, ConceptsData } from "@/lib/library/types";

type ParsedConcept = Omit<Concept, "id">;

const FIELD_RE = /^(PAGES|TITLE|BODY|POINTS|EXAMPLE|MISCONCEPTION):\s*(.*)$/;
type Field = "PAGES" | "TITLE" | "BODY" | "POINTS" | "EXAMPLE" | "MISCONCEPTION";

function parseConceptBlock(block: string): ParsedConcept | null {
  // Some providers (Gemini) indent every line uniformly — same fix as
  // translateDocument.ts's batch-section parser.
  const lines = block.split("\n").map((l) => l.replace(/^[ \t]+/, ""));
  const collected: Record<Field, string[]> = {
    PAGES: [],
    TITLE: [],
    BODY: [],
    POINTS: [],
    EXAMPLE: [],
    MISCONCEPTION: [],
  };
  let current: Field | null = null;

  for (const line of lines) {
    const match = line.match(FIELD_RE);
    if (match) {
      current = match[1] as Field;
      if (match[2]) collected[current].push(match[2]);
      continue;
    }
    if (current === "POINTS" && line.trim().startsWith("-")) {
      collected.POINTS.push(line.trim().replace(/^-\s*/, ""));
      continue;
    }
    if (current && line.trim()) {
      collected[current].push(line.trim());
    }
  }

  const pages = collected.PAGES.join(",")
    .split(",")
    .map((s) => Number.parseInt(s.trim(), 10))
    .filter((n) => Number.isFinite(n));
  const title = collected.TITLE.join(" ").trim();
  if (pages.length === 0 || !title) return null;

  return {
    pages,
    title,
    body: collected.BODY.join(" ").trim(),
    keyPoints: collected.POINTS,
    example: collected.EXAMPLE.join(" ").trim() || undefined,
    misconception: collected.MISCONCEPTION.join(" ").trim() || undefined,
  };
}

export function parseConceptsResponse(raw: string): ParsedConcept[] | null {
  const blocks = raw
    .split("===CONCEPT===")
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 0) return null;

  const concepts: ParsedConcept[] = [];
  for (const block of blocks) {
    const parsed = parseConceptBlock(block);
    if (!parsed) return null;
    concepts.push(parsed);
  }
  return concepts;
}

export async function generateConcepts(docId: string): Promise<ConceptsData> {
  const document = await getDocument(docId);
  if (!document) throw new Error(`문서를 찾을 수 없습니다: ${docId}`);
  if (document.sections.length === 0) throw new Error("아직 번역된 내용이 없습니다.");

  const sortedSections = [...document.sections].sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages));
  const prompt = conceptsPrompt(
    sortedSections.map((s) => ({ pages: s.pages, title: s.title, translatedText: s.translatedText })),
  );

  const result = await runWithFallback(prompt, undefined, config.geminiApiKeyConceptsTutor);
  const parsed = parseConceptsResponse(result.text);
  if (!parsed) throw new Error("개념을 생성하지 못했습니다. 잠시 후 다시 시도해주세요.");

  const concepts: Concept[] = parsed.map((c) => ({ id: randomUUID(), ...c }));
  const data: ConceptsData = {
    concepts,
    meta: { provider: result.provider, model: result.model, durationMs: result.durationMs },
  };
  await saveDocumentConcepts(docId, data);
  return data;
}
