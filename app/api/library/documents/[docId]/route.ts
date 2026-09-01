import { NextResponse } from "next/server";
import { deleteDocument, getDocument, moveDocument, renameDocument } from "@/lib/library/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/library/documents/[docId]">) {
  const { docId } = await ctx.params;
  const document = await getDocument(docId);
  if (!document) {
    return NextResponse.json({ error: "문서를 찾을 수 없습니다." }, { status: 404 });
  }
  return NextResponse.json(document);
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/library/documents/[docId]">) {
  const { docId } = await ctx.params;
  const body = await request.json().catch(() => null);

  try {
    let meta = null;
    if (typeof body?.name === "string" && body.name.trim()) {
      meta = await renameDocument(docId, body.name.trim());
    }
    if ("folderId" in (body ?? {})) {
      meta = await moveDocument(docId, body.folderId);
    }
    if (!meta) {
      return NextResponse.json({ error: "변경할 내용이 없습니다." }, { status: 400 });
    }
    return NextResponse.json({ document: meta });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/library/documents/[docId]">) {
  const { docId } = await ctx.params;
  await deleteDocument(docId);
  return NextResponse.json({ ok: true });
}
