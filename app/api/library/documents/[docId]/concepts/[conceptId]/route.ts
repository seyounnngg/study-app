import { NextResponse } from "next/server";
import { regenerateConcept } from "@/lib/library/generateConcepts";

export async function POST(
  _request: Request,
  ctx: RouteContext<"/api/library/documents/[docId]/concepts/[conceptId]">,
) {
  const { docId, conceptId } = await ctx.params;
  try {
    return NextResponse.json({ concept: await regenerateConcept(docId, conceptId) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
