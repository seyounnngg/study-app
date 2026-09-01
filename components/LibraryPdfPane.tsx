"use client";

import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

export interface ScrollTarget {
  pageNumber: number;
  nonce: number;
}

interface LibraryPdfPaneProps {
  fileUrl: string;
  scrollTarget: ScrollTarget | null;
}

// Rendering every page's <canvas> at once (react-pdf's default pattern for a
// "list of Page components") pegs the main thread on documents like our
// 44-page test PDF and hangs the tab. Only render a page once its wrapper
// scrolls near the viewport; keep it rendered once it has (no unmounting on
// scroll-away — that's a cheap, sufficient fix at this document-size scale).
function LazyPage({
  pageNumber,
  scale,
  registerRef,
}: {
  pageNumber: number;
  scale: number;
  registerRef: (pageNumber: number, el: HTMLDivElement | null) => void;
}) {
  const [visible, setVisible] = useState(false);
  const elRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (visible) return;
    const el = elRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={(el) => {
        elRef.current = el;
        registerRef(pageNumber, el);
      }}
    >
      {visible ? (
        <Page
          pageNumber={pageNumber}
          scale={scale}
          renderAnnotationLayer={false}
          renderTextLayer={false}
          className="shadow-lg"
        />
      ) : (
        <div style={{ width: 612 * scale, height: 792 * scale }} className="bg-neutral-900" />
      )}
    </div>
  );
}

export default function LibraryPdfPane({ fileUrl, scrollTarget }: LibraryPdfPaneProps) {
  const [scale, setScale] = useState(1.1);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!scrollTarget) return;
    pageRefs.current[scrollTarget.pageNumber]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [scrollTarget]);

  return (
    <div className="flex h-full flex-col bg-neutral-950">
      <div className="flex shrink-0 items-center justify-center gap-3 border-b border-neutral-800 px-3 py-1.5 text-sm text-neutral-300">
        <button
          onClick={() => setScale((s) => Math.max(0.5, Math.round((s - 0.1) * 10) / 10))}
          className="rounded px-2 py-0.5 hover:bg-neutral-800"
          aria-label="축소"
        >
          −
        </button>
        <span className="w-12 text-center tabular-nums">{Math.round(scale * 100)}%</span>
        <button
          onClick={() => setScale((s) => Math.min(2.5, Math.round((s + 0.1) * 10) / 10))}
          className="rounded px-2 py-0.5 hover:bg-neutral-800"
          aria-label="확대"
        >
          +
        </button>
      </div>
      <div className="flex-1 overflow-auto">
        <div className="flex flex-col items-center gap-4 p-4">
          {loadError ? (
            <p className="text-sm text-red-400">{loadError}</p>
          ) : (
            <Document
              file={fileUrl}
              onLoadSuccess={(pdf) => setNumPages(pdf.numPages)}
              onLoadError={(err) => setLoadError(err.message)}
              loading={<p className="text-sm text-neutral-500">PDF 불러오는 중...</p>}
            >
              {numPages &&
                Array.from({ length: numPages }, (_, i) => i + 1).map((pageNumber) => (
                  <LazyPage
                    key={pageNumber}
                    pageNumber={pageNumber}
                    scale={scale}
                    registerRef={(n, el) => {
                      pageRefs.current[n] = el;
                    }}
                  />
                ))}
            </Document>
          )}
        </div>
      </div>
    </div>
  );
}
