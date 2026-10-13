import { randomUUID } from "node:crypto";
import { config } from "@/lib/config";
import { runWithFallback } from "@/lib/ai/orchestrate";
import { conceptsPrompt, singleConceptPrompt, type ConceptSourceSection } from "@/lib/ai/prompts";
import type { FallbackResult } from "@/lib/ai/types";
import { nextConceptsTutorKeys } from "@/lib/ai/keyRotation";
import { getDocument, getDocumentConcepts, replaceConcept, saveDocumentConcepts } from "@/lib/library/store";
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

// Lenient variant for whole-document generation: skips a malformed block
// instead of rejecting the lot, and drops the last block of a cut-off
// response (it's incomplete).
function parseConceptsLenient(raw: string, truncated: boolean): ParsedConcept[] {
  const blocks = raw
    .split("===CONCEPT===")
    .map((b) => b.trim())
    .filter(Boolean);
  if (truncated) blocks.pop();
  return blocks.map(parseConceptBlock).filter((c): c is ParsedConcept => c !== null);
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

  const sortedSections = [...document.sections]
    .sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages))
    .map((s) => ({ pages: s.pages, title: s.title, translatedText: s.translatedText }));

  // A long document in one request used to come back cut off, silently
  // losing the concepts for its later pages. Generate per part instead
  // (two at a time, one per CONCEPTS_TUTOR key) and stitch them together.
  const groups = groupByChars(sortedSections, config.conceptGroupMaxChars);
  const start = Date.now();
  const results: ParsedConcept[][] = new Array(groups.length);
  let firstResult: FallbackResult | null = null;
  let next = 0;
  async function worker() {
    while (next < groups.length) {
      const index = next++;
      results[index] = await conceptsForGroup(groups[index], { index: index + 1, total: groups.length }, (r) => {
        firstResult ??= r;
      });
    }
  }
  await Promise.all([worker(), worker()]);

  const parsed = results.flat().sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages));
  if (parsed.length === 0 || !firstResult) throw new Error("개념을 생성하지 못했습니다. 잠시 후 다시 시도해주세요.");
  const { provider, model } = firstResult as FallbackResult;

  const concepts: Concept[] = parsed.map((c) => ({ id: randomUUID(), ...c }));
  const data: ConceptsData = { concepts, meta: { provider, model, durationMs: Date.now() - start } };
  await saveDocumentConcepts(docId, data);
  return data;
}

function groupByChars(sections: ConceptSourceSection[], maxChars: number): ConceptSourceSection[][] {
  const groups: ConceptSourceSection[][] = [];
  let current: ConceptSourceSection[] = [];
  let chars = 0;
  for (const section of sections) {
    if (current.length > 0 && chars + section.translatedText.length > maxChars) {
      groups.push(current);
      current = [];
      chars = 0;
    }
    current.push(section);
    chars += section.translatedText.length;
  }
  if (current.length > 0) groups.push(current);
  return groups;
}

// If the answer still gets cut off, split the part in half and ask again for
// each half, so no page range is left without concepts.
async function conceptsForGroup(
  sections: ConceptSourceSection[],
  part: { index: number; total: number },
  onResult: (r: FallbackResult) => void,
): Promise<ParsedConcept[]> {
  const result = await runWithFallback(conceptsPrompt(sections, part), undefined, nextConceptsTutorKeys());
  onResult(result);
  const truncated = result.finishReason !== undefined && result.finishReason !== "stop";
  if (truncated && sections.length > 1) {
    const mid = Math.ceil(sections.length / 2);
    const [first, second] = await Promise.all([
      conceptsForGroup(sections.slice(0, mid), part, onResult),
      conceptsForGroup(sections.slice(mid), part, onResult),
    ]);
    return [...first, ...second];
  }
  return parseConceptsLenient(result.text, truncated);
}

export async function regenerateConcept(docId: string, conceptId: string): Promise<Concept> {
  const [document, data] = await Promise.all([getDocument(docId), getDocumentConcepts(docId)]);
  if (!document) throw new Error(`문서를 찾을 수 없습니다: ${docId}`);
  const existing = data?.concepts.find((c) => c.id === conceptId);
  if (!existing) throw new Error("개념을 찾을 수 없습니다.");

  const wanted = new Set(existing.pages);
  const sections = document.sections
    .filter((s) => s.pages.some((p) => wanted.has(p)))
    .sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages))
    .map((s) => ({ pages: s.pages, title: s.title, translatedText: s.translatedText }));
  if (sections.length === 0) throw new Error("이 개념의 원문 번역을 찾을 수 없습니다.");

  const result = await runWithFallback(
    singleConceptPrompt({ title: existing.title, pages: existing.pages, sections }),
    undefined,
    nextConceptsTutorKeys(),
  );
  const parsed = parseConceptsResponse(result.text)?.[0];
  if (!parsed) throw new Error("개념을 다시 생성하지 못했습니다. 잠시 후 다시 시도해주세요.");

  // Same block, new content: keep its id, title and pages so it stays in place.
  const concept: Concept = { ...parsed, id: existing.id, title: existing.title, pages: existing.pages };
  await replaceConcept(docId, conceptId, concept);
  return concept;
}
