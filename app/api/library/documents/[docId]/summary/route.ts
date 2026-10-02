import { NextResponse } from "next/server";
import { runWithFallback } from "@/lib/ai/orchestrate";
import { documentSummaryPrompt } from "@/lib/ai/prompts";
import { config } from "@/lib/config";
import { getDocument, updateDocumentSummary } from "@/lib/library/store";

export async function POST(_request: Request, ctx: RouteContext<"/api/library/documents/[docId]/summary">) {
  const { docId } = await ctx.params;

  const document = await getDocument(docId);
  if (!document) {
    return NextResponse.json({ error: "문서를 찾을 수 없습니다." }, { status: 404 });
  }
  if (document.meta.summary) {
    return NextResponse.json({ summary: document.meta.summary });
  }
  if (document.sections.length === 0) {
    return NextResponse.json({ error: "아직 번역된 내용이 없습니다." }, { status: 409 });
  }

  const fullText = [...document.sections]
    .sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages))
    .map((s) => s.translatedText)
    .join("\n\n");

  try {
    const result = await runWithFallback(documentSummaryPrompt(fullText), undefined, [
      config.geminiApiKeyTranslateA,
      config.geminiApiKeyTranslateB,
    ]);
    const summary = {
      text: result.text,
      provider: result.provider,
      model: result.model,
      durationMs: result.durationMs,
    };
    await updateDocumentSummary(docId, summary);
    return NextResponse.json({ summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
