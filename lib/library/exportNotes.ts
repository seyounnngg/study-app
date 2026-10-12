import type { DocumentDetail } from "@/lib/library/types";

export type NotesScope = "notes" | "full";

// [3,4,5] → "p.3-5", [13,15] → "p.13, 15" (a range would imply p.14).
function pageLabel(pages: number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const contiguous = sorted.every((p, i) => i === 0 || p === sorted[i - 1] + 1);
  if (sorted.length === 1) return `p.${sorted[0]}`;
  return contiguous ? `p.${sorted[0]}-${sorted[sorted.length - 1]}` : `p.${sorted.join(", ")}`;
}

// One Markdown document for exam prep: summary and concepts first (the
// condensed part), then — for "full" — every block's translation with its
// easy explanation. Used for the .md download and the print page alike.
export function buildStudyNotes(detail: DocumentDetail, scope: NotesScope): string {
  const out: string[] = [`# ${detail.meta.name}`, ""];

  if (detail.meta.summary?.text) {
    out.push("## 요약", "", detail.meta.summary.text.trim(), "");
  }

  const concepts = [...(detail.concepts?.concepts ?? [])].sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages));
  if (concepts.length > 0) {
    out.push("## 핵심 개념", "");
    for (const c of concepts) {
      out.push(`### ${c.title} (${pageLabel(c.pages)})`, "");
      if (c.body) out.push(c.body, "");
      if (c.keyPoints.length > 0) out.push(...c.keyPoints.map((p) => `- ${p}`), "");
      if (c.example) out.push(`**예시** — ${c.example}`, "");
      if (c.misconception) out.push(`**자주 하는 오해** — ${c.misconception}`, "");
    }
  } else {
    out.push("_개념 탭에서 개념을 생성하면 여기에 함께 들어가요._", "");
  }

  if (scope === "full") {
    out.push("## 전체 번역", "");
    const sections = [...detail.sections]
      .filter((s) => !s.translatedText.startsWith("이 페이지 번역에 실패"))
      .sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages));
    for (const s of sections) {
      out.push(`### ${s.title ?? "(제목 없음)"} (${pageLabel(s.pages)})`, "");
      // The translation's own ### headings would collide with the block
      // heading above; demote them one level.
      out.push(s.translatedText.replace(/^###\s/gm, "#### ").trim(), "");
      if (s.explain?.text) {
        out.push("> **쉬운 설명**", ">", ...s.explain.text.trim().split("\n").map((l) => `> ${l}`), "");
      }
    }
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
