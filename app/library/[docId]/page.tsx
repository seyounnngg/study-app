import DocumentViewer from "@/components/DocumentViewer";

// ?page=N&tab=concepts — used by 자료실 search results to open a document
// right at the matching page (and tab).
export default async function LibraryDocumentPage({ params, searchParams }: PageProps<"/library/[docId]">) {
  const { docId } = await params;
  const { page, tab } = await searchParams;
  const initialPage = Number(Array.isArray(page) ? page[0] : page);
  return (
    <DocumentViewer
      docId={docId}
      initialPage={Number.isInteger(initialPage) && initialPage > 0 ? initialPage : undefined}
      initialTab={tab === "concepts" || tab === "tutor" ? tab : undefined}
    />
  );
}
