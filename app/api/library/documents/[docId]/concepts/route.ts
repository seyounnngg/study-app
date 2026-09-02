import { NextResponse } from "next/server";
import { generateConcepts } from "@/lib/library/generateConcepts";
import { getDocument, getDocumentConcepts } from "@/lib/library/store";

export async function POST(request: Request, ctx: RouteContext<"/api/library/documents/[docId]/concepts">) {
  const { docId } = await ctx.params;
  const body = await request.json().catch(() => null);
  const force = body?.force === true;

  const document = await getDocument(docId);
  if (!document) {
    return NextResponse.json({ error: "문서를 찾을 수 없습니다." }, { status: 404 });
  }
  if (document.meta.status !== "ready") {
    return NextResponse.json({ error: "번역이 끝나야 개념을 생성할 수 있어요." }, { status: 409 });
  }

  if (!force) {
    const cached = await getDocumentConcepts(docId);
    if (cached) {
      return NextResponse.json({ concepts: cached });
    }
  }

  try {
    const concepts = await generateConcepts(docId);
    return NextResponse.json({ concepts });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
