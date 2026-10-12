import { listDocuments, updateDocumentStatus } from "@/lib/library/store";
import { translateDocument } from "@/lib/library/translateDocument";

// Translation runs in the background after the upload request returns, so a
// restart or redeploy mid-way used to leave the document stuck on "번역 중"
// forever. On startup, pick those back up where they stopped.
export async function resumeInterruptedDocuments(): Promise<void> {
  const documents = await listDocuments();
  for (const doc of documents) {
    if (doc.status === "extracting") {
      // Died while reading the PDF itself — nothing to resume from.
      await updateDocumentStatus(doc.id, "error", "업로드 처리 중 서버가 재시작돼 중단됐습니다. 다시 올려주세요.");
    } else if (doc.status === "translating") {
      console.log(`[library] resuming interrupted translation: ${doc.id} (${doc.name})`);
      translateDocument(doc.id).catch((err) =>
        updateDocumentStatus(doc.id, "error", err instanceof Error ? err.message : String(err)),
      );
    }
  }
}
