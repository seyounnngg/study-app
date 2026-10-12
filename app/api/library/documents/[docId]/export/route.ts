import { buildStudyNotes } from "@/lib/library/exportNotes";
import { getDocument } from "@/lib/library/store";

// ?scope=notes (요약·개념) | full (+ 전체 번역·쉬운 설명) → a .md download.
export async function GET(request: Request, ctx: RouteContext<"/api/library/documents/[docId]/export">) {
  const { docId } = await ctx.params;
  const detail = await getDocument(docId);
  if (!detail) return new Response("문서를 찾을 수 없습니다.", { status: 404 });

  const scope = new URL(request.url).searchParams.get("scope") === "full" ? "full" : "notes";
  const filename = `${detail.meta.name.replace(/\.pdf$/i, "")} ${scope === "full" ? "전체" : "요약·개념"}.md`;
  return new Response(buildStudyNotes(detail, scope), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      // filename* carries the Korean name; the ASCII filename is a fallback.
      "Content-Disposition": `attachment; filename="notes.md"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    },
  });
}
