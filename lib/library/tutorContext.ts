import type { Section } from "@/lib/library/types";

const MAX_CONTEXT_CHARS = 24000;

// Each section is tagged with its pages so the tutor can cite them (and the
// panel turns those citations into page badges). When the whole document
// doesn't fit, keep the sections closest to the page the student is on
// rather than always the first N characters — a question about p.40 of a
// long deck used to get an answer built only from the opening pages.
export function buildTutorContext(
  sections: Section[],
  currentPage?: number,
  maxChars = MAX_CONTEXT_CHARS,
): { context: string; note?: string } {
  const sorted = [...sections].sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages));
  const render = (s: Section) => {
    const pages = s.pages.length > 1 ? `${Math.min(...s.pages)}-${Math.max(...s.pages)}` : `${s.pages[0]}`;
    return `[p.${pages}]${s.title ? ` ${s.title}` : ""}\n${s.translatedText}`;
  };
  const all = sorted.map(render);
  const total = all.reduce((n, t) => n + t.length + 2, 0);
  if (total <= maxChars) return { context: all.join("\n\n") };

  const anchor = currentPage ?? 1;
  const distance = (s: Section) => Math.min(...s.pages.map((p) => Math.abs(p - anchor)));
  const byCloseness = sorted.map((s, i) => ({ i, d: distance(s) })).sort((a, b) => a.d - b.d || a.i - b.i);
  const picked = new Set<number>();
  let used = 0;
  for (const { i } of byCloseness) {
    const len = all[i].length + 2;
    if (used + len > maxChars) continue;
    picked.add(i);
    used += len;
  }
  const kept = [...picked].sort((a, b) => a - b);
  if (kept.length === 0) return { context: all.join("\n\n").slice(0, maxChars), note: "자료가 길어 일부만 포함" };
  const from = Math.min(...sorted[kept[0]].pages);
  const to = Math.max(...sorted[kept[kept.length - 1]].pages);
  return {
    context: kept.map((i) => all[i]).join("\n\n"),
    note: `자료가 길어 학생이 보고 있는 p.${anchor} 주변인 p.${from}~p.${to} 위주로 일부만 포함`,
  };
}
