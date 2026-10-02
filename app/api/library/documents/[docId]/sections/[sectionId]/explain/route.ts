import { NextResponse } from "next/server";
import { explainPage } from "@/lib/ai/tasks";
import { config } from "@/lib/config";
import { getDocument, updateSectionExplain } from "@/lib/library/store";

export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/library/documents/[docId]/sections/[sectionId]/explain">,
) {
  const { docId, sectionId } = await ctx.params;

  const document = await getDocument(docId);
  if (!document) {
    return NextResponse.json({ error: "문서를 찾을 수 없습니다." }, { status: 404 });
  }
  const section = document.sections.find((s) => s.id === sectionId);
  if (!section) {
    return NextResponse.json({ error: "섹션을 찾을 수 없습니다." }, { status: 404 });
  }
  if (section.explain) {
    return NextResponse.json({ section });
  }

  try {
    const outcome = await explainPage(section.translatedText, "auto", [
      config.geminiApiKeyExplain,
      config.geminiApiKeyConceptsTutor,
    ]);
    if (outcome.mode !== "single") {
      throw new Error("explainPage returned a compare outcome for mode 'auto'");
    }
    const result = outcome.result;
    const updated = await updateSectionExplain(docId, sectionId, {
      text: result.text,
      provider: result.provider,
      model: result.model,
      durationMs: result.durationMs,
    });
    return NextResponse.json({ section: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
