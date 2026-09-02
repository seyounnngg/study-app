import { NextResponse } from "next/server";
import { getFolderPath } from "@/lib/library/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/library/folders/[folderId]/path">) {
  const { folderId } = await ctx.params;
  const path = await getFolderPath(folderId);
  return NextResponse.json({ path });
}
