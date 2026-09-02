import { NextResponse } from "next/server";
import { runWithFallback } from "@/lib/ai/orchestrate";
import { tutorPrompt, type TutorHistoryTurn } from "@/lib/ai/prompts";
import { getDocument } from "@/lib/library/store";

const MAX_CONTEXT_CHARS = 24000;

export async function POST(request: Request, ctx: RouteContext<"/api/library/documents/[docId]/tutor">) {
  const { docId } = await ctx.params;
  const body = await request.json().catch(() => null);

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json({ error: "질문을 입력해주세요." }, { status: 400 });
  }
  const quote = typeof body?.quote === "string" && body.quote.trim() ? body.quote.trim() : undefined;
  const history: TutorHistoryTurn[] = Array.isArray(body?.history)
    ? body.history.filter(
        (t: unknown): t is TutorHistoryTurn =>
          !!t &&
          typeof t === "object" &&
          (t as TutorHistoryTurn).role &&
          ["user", "assistant"].includes((t as TutorHistoryTurn).role) &&
          typeof (t as TutorHistoryTurn).content === "string",
      )
    : [];

  const document = await getDocument(docId);
  if (!document) {
    return NextResponse.json({ error: "문서를 찾을 수 없습니다." }, { status: 404 });
  }

  const fullContext = [...document.sections]
    .sort((a, b) => Math.min(...a.pages) - Math.min(...b.pages))
    .map((s) => s.translatedText)
    .join("\n\n");
  const context =
    fullContext.length > MAX_CONTEXT_CHARS
      ? `${fullContext.slice(0, MAX_CONTEXT_CHARS)}\n...(자료가 길어 일부 생략)`
      : fullContext;

  try {
    const result = await runWithFallback(tutorPrompt({ context, quote, history, question }));
    return NextResponse.json({
      answer: result.text,
      provider: result.provider,
      model: result.model,
      durationMs: result.durationMs,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
