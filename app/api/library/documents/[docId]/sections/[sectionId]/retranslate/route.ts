import { NextResponse } from "next/server";
import { INTERACTIVE_RETRY } from "@/lib/ai/orchestrate";
import { retranslateSection } from "@/lib/library/translateDocument";
import { explainSectionsBatch } from "@/lib/library/explainSections";
import { getDocument, getDocumentSections, replaceSection } from "@/lib/library/store";

export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/library/documents/[docId]/sections/[sectionId]/retranslate">,
) {
  const { docId, sectionId } = await ctx.params;

  const document = await getDocument(docId);
  const section = document?.sections.find((s) => s.id === sectionId);
  if (!document || !section) {
    return NextResponse.json({ error: "섹션을 찾을 수 없습니다." }, { status: 404 });
  }
  if (document.meta.status === "translating") {
    return NextResponse.json({ error: "전체 번역이 끝난 뒤에 다시 생성할 수 있어요." }, { status: 409 });
  }

  try {
    const replacement = await retranslateSection(docId, section.pages, section.title);
    await replaceSection(docId, sectionId, replacement);
    // Rebuild the easy explanation too, like a full translation does, so a
    // block re-generate doesn't leave it behind. Best effort: if it fails the
    // block still has its new translation and the explain button works.
    await explainSectionsBatch(docId, [replacement], INTERACTIVE_RETRY).catch(() => undefined);
    const saved = (await getDocumentSections(docId)).find((s) => s.id === replacement.id);
    return NextResponse.json({ section: saved ?? replacement });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
