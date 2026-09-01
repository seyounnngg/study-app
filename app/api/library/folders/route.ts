import { NextResponse } from "next/server";
import { createFolder, listFolders } from "@/lib/library/store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parentId = searchParams.get("parentId");
  const folders = await listFolders(parentId);
  return NextResponse.json({ folders });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const name = body?.name;
  const parentId = typeof body?.parentId === "string" ? body.parentId : null;
  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "폴더 이름이 필요합니다." }, { status: 400 });
  }
  const folder = await createFolder(name.trim(), parentId);
  return NextResponse.json({ folder }, { status: 201 });
}
