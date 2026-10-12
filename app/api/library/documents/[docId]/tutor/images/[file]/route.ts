import { readTutorImage } from "@/lib/library/store";

export async function GET(_request: Request, ctx: RouteContext<"/api/library/documents/[docId]/tutor/images/[file]">) {
  const { docId, file } = await ctx.params;
  const image = await readTutorImage(docId, file);
  if (!image) return new Response("이미지를 찾을 수 없습니다.", { status: 404 });
  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mimeType,
      // File names are random UUIDs and never reused, so the content behind a
      // URL never changes.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
