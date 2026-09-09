"use client";

import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";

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
  placeholderSize,
  registerRef,
}: {
  pageNumber: number;
  scale: number;
  placeholderSize: { width: number; height: number };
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
      data-page-number={pageNumber}
      ref={(el) => {
        elRef.current = el;
        registerRef(pageNumber, el);
      }}
      // `mx-auto` instead of a parent `items-center` flex: when a page is
      // wider than the pane (a narrow window, or a zoomed-in landscape
      // slide), flex-centering pushes half the overflow to the left of the
      // scroll container's origin, which scrollLeft can never reach — the
      // page's left edge becomes permanently invisible. Auto margins
      // degrade to 0 once content overflows, so the page's left edge always
      // sits at the scrollable origin and the whole thing stays reachable.
      className="w-fit mx-auto"
    >
      {visible ? (
        <Page
          pageNumber={pageNumber}
          scale={scale}
          renderAnnotationLayer={false}
          renderTextLayer={true}
          className="shadow-lg"
        />
      ) : (
        <div
          style={{ width: placeholderSize.width * scale, height: placeholderSize.height * scale }}
          className="bg-neutral-900"
        />
      )}
    </div>
  );
}

// US Letter portrait at 72dpi — only used for the very first frame before
// the real page size (fetched from page 1) arrives.
const FALLBACK_PAGE_SIZE = { width: 612, height: 792 };

const MIN_SCALE = 0.5;
const MAX_SCALE = 2.5;
function clampScale(s: number) {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
}

function touchDistance(touches: TouchList) {
  const [a, b] = [touches[0], touches[1]];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

export default function LibraryPdfPane({ fileUrl, scrollTarget }: LibraryPdfPaneProps) {
  const [scale, setScale] = useState(1.1);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [editingPage, setEditingPage] = useState(false);
  const [pageDraft, setPageDraft] = useState("");
  // Distance between the two touch points at the start of a pinch, so each
  // touchmove can scale relative to how much closer/further apart they've
  // gotten since — not since the whole gesture began.
  const pinchStartRef = useRef<number | null>(null);
  // Presentation-style PDFs are usually landscape, not portrait — sizing
  // not-yet-rendered pages' placeholders off the real page 1 dimensions
  // (instead of assuming Letter portrait) keeps scroll offsets accurate,
  // since a wrong placeholder height shifts everything once real pages
  // swap in and the document's total height changes.
  const [pageSize, setPageSize] = useState<{ width: number; height: number }>(FALLBACK_PAGE_SIZE);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const ratiosRef = useRef<Map<number, number>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!scrollTarget) return;
    pageRefs.current[scrollTarget.pageNumber]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [scrollTarget]);

  // Trackpad pinch arrives as a ctrlKey wheel event (the browser's own
  // gesture-to-wheel translation); touchscreen pinch arrives as real
  // multi-touch events. Both need a non-passive listener to preventDefault
  // the browser's native page-zoom/scroll, which React's onWheel/onTouchMove
  // props can't guarantee, so this is wired up manually.
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    function handleWheel(e: WheelEvent) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setScale((s) => clampScale(s * (1 - e.deltaY * 0.01)));
    }

    function handleTouchStart(e: TouchEvent) {
      if (e.touches.length === 2) pinchStartRef.current = touchDistance(e.touches);
    }

    function handleTouchMove(e: TouchEvent) {
      if (e.touches.length !== 2 || pinchStartRef.current === null) return;
      const start = pinchStartRef.current;
      e.preventDefault();
      const distance = touchDistance(e.touches);
      setScale((s) => clampScale(s * (distance / start)));
      pinchStartRef.current = distance;
    }

    function handleTouchEnd(e: TouchEvent) {
      if (e.touches.length < 2) pinchStartRef.current = null;
    }

    el.addEventListener("wheel", handleWheel, { passive: false });
    el.addEventListener("touchstart", handleTouchStart, { passive: false });
    el.addEventListener("touchmove", handleTouchMove, { passive: false });
    el.addEventListener("touchend", handleTouchEnd);
    return () => {
      el.removeEventListener("wheel", handleWheel);
      el.removeEventListener("touchstart", handleTouchStart);
      el.removeEventListener("touchmove", handleTouchMove);
      el.removeEventListener("touchend", handleTouchEnd);
    };
  }, []);

  function startEditPage() {
    if (!numPages) return;
    setPageDraft(String(currentPage));
    setEditingPage(true);
  }

  function commitPageJump() {
    setEditingPage(false);
    const n = Number.parseInt(pageDraft, 10);
    if (!numPages || !Number.isFinite(n)) return;
    const target = Math.min(numPages, Math.max(1, n));
    pageRefs.current[target]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // Tracks which page is most visible in the scroll container to show a
  // "N of total" indicator — a single shared observer over every page
  // wrapper (already mounted once numPages is known), not a hook per page.
  useEffect(() => {
    if (!numPages) return;
    const root = scrollContainerRef.current;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const pageNumber = Number((entry.target as HTMLElement).dataset.pageNumber);
          if (!pageNumber) continue;
          ratiosRef.current.set(pageNumber, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        let best = 1;
        let bestRatio = 0;
        for (const [pageNumber, ratio] of ratiosRef.current) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            best = pageNumber;
          }
        }
        if (bestRatio > 0) setCurrentPage(best);
      },
      { root, threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
    );
    for (let i = 1; i <= numPages; i++) {
      const el = pageRefs.current[i];
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [numPages]);

  return (
    <div className="flex h-full flex-col bg-neutral-950">
      <div className="flex shrink-0 items-center justify-center gap-3 border-b border-neutral-800 px-3 py-1.5 text-sm text-neutral-300">
        {numPages && (
          <span className="flex items-center gap-1 tabular-nums text-neutral-400">
            {editingPage ? (
              <input
                autoFocus
                type="text"
                inputMode="numeric"
                value={pageDraft}
                onChange={(e) => setPageDraft(e.target.value)}
                onFocus={(e) => e.target.select()}
                onBlur={commitPageJump}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitPageJump();
                  if (e.key === "Escape") setEditingPage(false);
                }}
                className="w-8 rounded border border-neutral-700 bg-neutral-900 px-1 text-center text-neutral-100 outline-none"
              />
            ) : (
              <button onClick={startEditPage} className="rounded px-1 hover:bg-neutral-800 hover:text-neutral-100" title="페이지로 이동">
                {currentPage}
              </button>
            )}
            <span>of {numPages}</span>
          </span>
        )}
        <span className="text-neutral-700">|</span>
        <button
          onClick={() => setScale((s) => clampScale(Math.round((s - 0.1) * 10) / 10))}
          className="rounded px-2 py-0.5 hover:bg-neutral-800"
          aria-label="축소"
        >
          −
        </button>
        <span className="w-12 text-center tabular-nums">{Math.round(scale * 100)}%</span>
        <button
          onClick={() => setScale((s) => clampScale(Math.round((s + 0.1) * 10) / 10))}
          className="rounded px-2 py-0.5 hover:bg-neutral-800"
          aria-label="확대"
        >
          +
        </button>
      </div>
      <div ref={scrollContainerRef} className="flex-1 overflow-auto">
        <div className="flex flex-col gap-4 p-4">
          {loadError ? (
            <p className="text-sm text-red-400">{loadError}</p>
          ) : (
            <Document
              file={fileUrl}
              onLoadSuccess={(pdf) => {
                setNumPages(pdf.numPages);
                pdf.getPage(1).then((page) => {
                  const viewport = page.getViewport({ scale: 1 });
                  setPageSize({ width: viewport.width, height: viewport.height });
                });
              }}
              onLoadError={(err) => setLoadError(err.message)}
              loading={<p className="text-sm text-neutral-500">PDF 불러오는 중...</p>}
            >
              {numPages &&
                Array.from({ length: numPages }, (_, i) => i + 1).map((pageNumber) => (
                  <LazyPage
                    key={pageNumber}
                    pageNumber={pageNumber}
                    scale={scale}
                    placeholderSize={pageSize}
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
