import { NextResponse } from "next/server";
import { deleteTutorThread, renameTutorThread } from "@/lib/library/store";

export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/library/documents/[docId]/tutor/threads/[threadId]">,
) {
  const { docId, threadId } = await ctx.params;
  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json({ error: "제목을 입력해주세요." }, { status: 400 });
  }

  try {
    const thread = await renameTutorThread(docId, threadId, title);
    return NextResponse.json({ thread });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

export async function DELETE(
  _request: Request,
  ctx: RouteContext<"/api/library/documents/[docId]/tutor/threads/[threadId]">,
) {
  const { docId, threadId } = await ctx.params;
  await deleteTutorThread(docId, threadId);
  return NextResponse.json({ ok: true });
}
