import { NextResponse } from "next/server";
import { deleteFolder, moveFolder, renameFolder } from "@/lib/library/store";

export async function PATCH(request: Request, ctx: RouteContext<"/api/library/folders/[folderId]">) {
  const { folderId } = await ctx.params;
  const body = await request.json().catch(() => null);

  try {
    let folder = null;
    if (typeof body?.name === "string" && body.name.trim()) {
      folder = await renameFolder(folderId, body.name.trim());
    }
    if ("parentId" in (body ?? {})) {
      const parentId = typeof body.parentId === "string" ? body.parentId : null;
      folder = await moveFolder(folderId, parentId);
    }
    if (!folder) {
      return NextResponse.json({ error: "변경할 내용이 없습니다." }, { status: 400 });
    }
    return NextResponse.json({ folder });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 400 });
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
