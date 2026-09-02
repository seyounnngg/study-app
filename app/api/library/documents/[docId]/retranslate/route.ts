import { NextResponse } from "next/server";
import { after } from "next/server";
import { getDocumentMeta, resetDocumentTranslation, updateDocumentStatus } from "@/lib/library/store";
import { translateDocument } from "@/lib/library/translateDocument";

export async function POST(_request: Request, ctx: RouteContext<"/api/library/documents/[docId]/retranslate">) {
  const { docId } = await ctx.params;
  const meta = await getDocumentMeta(docId);
  if (!meta) {
    return NextResponse.json({ error: "문서를 찾을 수 없습니다." }, { status: 404 });
  }

  await resetDocumentTranslation(docId);

  after(() =>
    translateDocument(docId).catch((err) =>
      updateDocumentStatus(docId, "error", err instanceof Error ? err.message : String(err)),
    ),
  );

  return NextResponse.json({ ok: true });
}
