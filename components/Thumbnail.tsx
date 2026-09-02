"use client";

import { useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { FileIcon } from "@/components/icons";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

function Placeholder() {
  return (
    <div className="flex aspect-video w-full items-center justify-center bg-neutral-900">
      <FileIcon className="h-6 w-6 text-neutral-700" />
    </div>
  );
}

export default function Thumbnail({ docId }: { docId: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="overflow-hidden rounded-xl border border-white/[0.07]">
        <Placeholder />
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-xl border border-white/[0.07] bg-white">
      <Document
        file={`/api/library/documents/${docId}/file`}
        onLoadError={() => setFailed(true)}
        loading={<Placeholder />}
        error={<Placeholder />}
      >
        <Page
          pageNumber={1}
          width={168}
          renderAnnotationLayer={false}
          renderTextLayer={false}
          onLoadError={() => setFailed(true)}
        />
      </Document>
    </div>
  );
}
