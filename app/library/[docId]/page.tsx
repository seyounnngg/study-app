import DocumentViewer from "@/components/DocumentViewer";

export default async function LibraryDocumentPage({
  params,
}: PageProps<"/library/[docId]">) {
  const { docId } = await params;
  return <DocumentViewer docId={docId} />;
}
