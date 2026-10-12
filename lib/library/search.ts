import { getDocumentConcepts, getDocumentPages, getDocumentSections, listDocuments } from "@/lib/library/store";

export type SearchKind = "name" | "section" | "concept" | "original";

export interface SearchHit {
  docId: string;
  docName: string;
  kind: SearchKind;
  page: number | null;
  title?: string;
  snippet: string;
}

const MAX_HITS_PER_DOC = 20;
const MAX_HITS = 100;
const SNIPPET_RADIUS = 50;

// Markdown markers would only clutter a one-line snippet.
function plain(text: string): string {
  return text
    .replace(/[*_`#>|]+/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

function matchSnippet(text: string, terms: string[]): string | null {
  const flat = plain(text);
  const lower = flat.toLowerCase();
  if (!terms.every((t) => lower.includes(t))) return null;
  const at = lower.indexOf(terms[0]);
  const start = Math.max(0, at - SNIPPET_RADIUS);
  const end = Math.min(flat.length, at + terms[0].length + SNIPPET_RADIUS);
  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}

// Every word of the query has to appear in the same block (translation
// section, concept card, original page or document name), case-insensitive.
export async function searchLibrary(query: string): Promise<SearchHit[]> {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const hits: SearchHit[] = [];
  for (const doc of await listDocuments()) {
    const docHits: SearchHit[] = [];
    const add = (hit: Omit<SearchHit, "docId" | "docName">) => docHits.push({ docId: doc.id, docName: doc.name, ...hit });

    if (terms.every((t) => doc.name.toLowerCase().includes(t))) add({ kind: "name", page: null, snippet: doc.name });

    const [sections, concepts, pages] = await Promise.all([
      getDocumentSections(doc.id),
      getDocumentConcepts(doc.id),
      getDocumentPages(doc.id),
    ]);

    const sectionPages = new Set<number>();
    for (const s of [...sections].sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages))) {
      if (s.translatedText.startsWith("이 페이지 번역에 실패")) continue;
      const snippet = matchSnippet(`${s.title ?? ""}\n${s.translatedText}`, terms);
      if (!snippet) continue;
      add({ kind: "section", page: Math.min(...s.pages), title: s.title, snippet });
      s.pages.forEach((p) => sectionPages.add(p));
    }

    for (const c of concepts?.concepts ?? []) {
      const text = [c.title, c.body, ...c.keyPoints, c.example ?? "", c.misconception ?? ""].join("\n");
      const snippet = matchSnippet(text, terms);
      if (snippet) add({ kind: "concept", page: Math.min(...c.pages), title: c.title, snippet });
    }

    // The English original catches terms the translation phrased differently;
    // skipped for pages whose translation already matched, to avoid doubles.
    for (const p of pages) {
      if (sectionPages.has(p.pageNumber)) continue;
      const snippet = matchSnippet(p.text, terms);
      if (snippet) add({ kind: "original", page: p.pageNumber, snippet });
    }

    hits.push(...docHits.slice(0, MAX_HITS_PER_DOC));
    if (hits.length >= MAX_HITS) break;
  }
  return hits.slice(0, MAX_HITS);
}
