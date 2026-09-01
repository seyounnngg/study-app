import { NextResponse } from "next/server";
import { deleteFolder, renameFolder } from "@/lib/library/store";

export async function PATCH(request: Request, ctx: RouteContext<"/api/library/folders/[folderId]">) {
  const { folderId } = await ctx.params;
  const body = await request.json().catch(() => null);
  const name = body?.name;
  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "폴더 이름이 필요합니다." }, { status: 400 });
  }
  try {
    const folder = await renameFolder(folderId, name.trim());
    return NextResponse.json({ folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/library/folders/[folderId]">) {
  const { folderId } = await ctx.params;
  try {
    await deleteFolder(folderId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
