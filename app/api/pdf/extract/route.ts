import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { extractPages } from "@/lib/pdf/extractPages";

export async function POST(request: Request) {
  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "PDF 파일이 필요합니다." }, { status: 400 });
  }

  const maxBytes = config.maxUploadMb * 1024 * 1024;
  if (file.size > maxBytes) {
    return NextResponse.json(
      { error: `파일이 너무 큽니다. ${config.maxUploadMb}MB 이하로 업로드해주세요.` },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  try {
    const { pages, pageCount } = await extractPages(buffer);
    return NextResponse.json({ pages, pageCount });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: `PDF를 읽는 중 오류가 발생했습니다: ${message}` },
      { status: 400 },
    );
  }
}
