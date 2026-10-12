import { NextResponse } from "next/server";
import { searchLibrary } from "@/lib/library/search";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) return NextResponse.json({ hits: [] });
  return NextResponse.json({ hits: await searchLibrary(query) });
}
