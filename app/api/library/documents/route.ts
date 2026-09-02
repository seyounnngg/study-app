import { NextResponse } from "next/server";
import { after } from "next/server";
import { config } from "@/lib/config";
import { createDocument, listDocuments, updateDocumentStatus } from "@/lib/library/store";
import { translateDocument } from "@/lib/library/translateDocument";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const folderIdParam = searchParams.get("folderId");
  const folderId = folderIdParam === null ? undefined : folderIdParam === "unfiled" ? null : folderIdParam;

  const documents = await listDocuments(folderId);
  return NextResponse.json({ documents });
}

export async function POST(request: Request) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `업로드 요청을 읽는 중 오류가 발생했습니다: ${message}` }, { status: 400 });
  }
  const file = formData.get("file");
  const nameField = formData.get("name");
  const folderIdField = formData.get("folderId");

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

  const name = typeof nameField === "string" && nameField.trim() ? nameField.trim() : file.name;
  const folderId = typeof folderIdField === "string" && folderIdField ? folderIdField : null;
  const buffer = Buffer.from(await file.arrayBuffer());

  let document;
  try {
    document = await createDocument({ name, folderId, originalFilename: file.name, buffer });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `PDF를 읽는 중 오류가 발생했습니다: ${message}` }, { status: 400 });
  }

  after(() =>
    translateDocument(document.id).catch((err) =>
      updateDocumentStatus(document.id, "error", err instanceof Error ? err.message : String(err)),
    ),
  );

  return NextResponse.json({ document }, { status: 201 });
}
