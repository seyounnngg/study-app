import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { getDocumentMeta, getSourcePdfPath } from "@/lib/library/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/library/documents/[docId]/file">) {
  const { docId } = await ctx.params;
  const meta = await getDocumentMeta(docId);
  if (!meta) {
    return NextResponse.json({ error: "문서를 찾을 수 없습니다." }, { status: 404 });
  }

  const buffer = await readFile(getSourcePdfPath(docId));
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
