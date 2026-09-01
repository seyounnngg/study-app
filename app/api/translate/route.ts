import { NextResponse } from "next/server";
import { translatePage } from "@/lib/ai/tasks";
import type { AiMode } from "@/lib/ai/types";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const text = body?.text;
  const mode: AiMode = body?.mode ?? "auto";

  if (typeof text !== "string" || !text.trim()) {
    return NextResponse.json({ error: "번역할 텍스트가 없습니다." }, { status: 400 });
  }

  try {
    const outcome = await translatePage(text, mode);
    return NextResponse.json(outcome);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
