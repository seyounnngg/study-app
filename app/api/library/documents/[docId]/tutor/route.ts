import { NextResponse } from "next/server";
import { runWithFallback } from "@/lib/ai/orchestrate";
import { tutorPrompt, type TutorHistoryTurn } from "@/lib/ai/prompts";
import { nextConceptsTutorKeys } from "@/lib/ai/keyPairs";
import { appendTutorMessages, createTutorThread, getDocument } from "@/lib/library/store";
import type { AiImage } from "@/lib/ai/types";
import type { TutorMessage } from "@/lib/library/types";

const MAX_CONTEXT_CHARS = 24000;
const MAX_IMAGE_BASE64_CHARS = 8_000_000;

export async function POST(request: Request, ctx: RouteContext<"/api/library/documents/[docId]/tutor">) {
  const { docId } = await ctx.params;
  const body = await request.json().catch(() => null);

  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json({ error: "질문을 입력해주세요." }, { status: 400 });
  }
  const requestedThreadId = typeof body?.threadId === "string" && body.threadId ? body.threadId : undefined;
  const requestedTitle = typeof body?.title === "string" && body.title.trim() ? body.title.trim() : null;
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

  let image: AiImage | undefined;
  if (body?.image && typeof body.image === "object") {
    const mimeType = typeof body.image.mimeType === "string" ? body.image.mimeType : "";
    const data = typeof body.image.data === "string" ? body.image.data : "";
    if (!mimeType.startsWith("image/") || !data) {
      return NextResponse.json({ error: "이미지 형식이 올바르지 않습니다." }, { status: 400 });
    }
    if (data.length > MAX_IMAGE_BASE64_CHARS) {
      return NextResponse.json({ error: "이미지 용량이 너무 큽니다." }, { status: 400 });
    }
    image = { mimeType, data };
  }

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
    const result = await runWithFallback(
      tutorPrompt({ context, quote, history, question, hasImage: !!image }),
      image,
      nextConceptsTutorKeys(),
    );
    // Created only after the AI call succeeds, so a failed request never
    // leaves an empty, message-less thread behind in tutor.json.
    const threadId = requestedThreadId ?? (await createTutorThread(docId, requestedTitle)).id;

    const userMessage: TutorMessage = {
      role: "user",
      content: question,
      quote,
      image: image ? { mimeType: image.mimeType, dataUrl: `data:${image.mimeType};base64,${image.data}` } : undefined,
    };
    const assistantMessage: TutorMessage = {
      role: "assistant",
      content: result.text,
      provider: result.provider,
      durationMs: result.durationMs,
    };
    await appendTutorMessages(docId, threadId, [userMessage, assistantMessage]);

    return NextResponse.json({
      threadId,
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
