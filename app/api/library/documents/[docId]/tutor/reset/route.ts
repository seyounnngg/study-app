import { NextResponse } from "next/server";
import { resetTutorMessages } from "@/lib/library/store";

export async function POST(_request: Request, ctx: RouteContext<"/api/library/documents/[docId]/tutor/reset">) {
  const { docId } = await ctx.params;
  await resetTutorMessages(docId);
  return NextResponse.json({ ok: true });
}
