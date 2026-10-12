import { notFound } from "next/navigation";
import Markdown from "@/components/Markdown";
import AutoPrint from "@/components/AutoPrint";
import { buildStudyNotes } from "@/lib/library/exportNotes";
import { getDocument } from "@/lib/library/store";

// Printable study notes (요약 · 개념 · 전체 번역). Opens the print dialog on
// load, where "PDF로 저장" turns it into a PDF.
export default async function PrintNotesPage({ params, searchParams }: PageProps<"/library/[docId]/print">) {
  const { docId } = await params;
  const { scope } = await searchParams;
  const detail = await getDocument(docId);
  if (!detail) notFound();

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      <article className="mx-auto max-w-3xl px-8 py-10 print:px-0 print:py-0">
        <Markdown tone="light">{buildStudyNotes(detail, scope === "notes" ? "notes" : "full")}</Markdown>
      </article>
      <AutoPrint />
    </div>
  );
}
