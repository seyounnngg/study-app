"use client";

import { useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

export default function Thumbnail({ docId }: { docId: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex aspect-video w-40 items-center justify-center rounded border border-neutral-800 bg-neutral-900 text-3xl">
        📄
      </div>
    );
  }

  return (
    <div className="w-40 overflow-hidden rounded border border-neutral-800 bg-white">
      <Document
        file={`/api/library/documents/${docId}/file`}
        onLoadError={() => setFailed(true)}
        loading={<div className="flex aspect-video w-40 items-center justify-center bg-neutral-900 text-lg">📄</div>}
        error={<div className="flex aspect-video w-40 items-center justify-center bg-neutral-900 text-lg">📄</div>}
      >
        <Page
          pageNumber={1}
          width={160}
          renderAnnotationLayer={false}
          renderTextLayer={false}
          onLoadError={() => setFailed(true)}
        />
      </Document>
    </div>
  );
}
