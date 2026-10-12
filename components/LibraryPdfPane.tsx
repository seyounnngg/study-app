"use client";

import { useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { SearchIcon, CloseIcon } from "@/components/icons";
import { SCROLL_ANCHOR_RESET_EVENT } from "@/components/SplitLayout";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

export interface ScrollTarget {
  pageNumber: number;
  nonce: number;
}

interface LibraryPdfPaneProps {
  fileUrl: string;
  scrollTarget: ScrollTarget | null;
  // Lets the AI tutor know which page the student is looking at.
  onPageChange?: (pageNumber: number) => void;
}

// Rendering every page's <canvas> at once (react-pdf's default pattern for a
// "list of Page components") pegs the main thread on documents like our
// 44-page test PDF and hangs the tab. Only render a page once its wrapper
// scrolls near the viewport; keep it rendered once it has (no unmounting on
// scroll-away — that's a cheap, sufficient fix at this document-size scale).
type TextRenderer = (item: { str: string; pageNumber: number; itemIndex: number }) => string;

function LazyPage({
  pageNumber,
  scale,
  placeholderSize,
  registerRef,
  textRenderer,
}: {
  pageNumber: number;
  scale: number;
  placeholderSize: { width: number; height: number };
  registerRef: (pageNumber: number, el: HTMLDivElement | null) => void;
  textRenderer?: TextRenderer;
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

  const placeholder = (
    <div
      style={{ width: placeholderSize.width * scale, height: placeholderSize.height * scale }}
      className="bg-neutral-900"
    />
  );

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
          customTextRenderer={textRenderer}
          className="shadow-lg"
          // react-pdf's default loading node is a one-line "Loading page…",
          // so every page scrolled past would briefly collapse to that height
          // while it renders — shifting everything below it and making a
          // smooth jump to a later page stop pages short of its target.
          loading={placeholder}
        />
      ) : (
        placeholder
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

type PdfDoc = Parameters<NonNullable<ComponentProps<typeof Document>["onLoadSuccess"]>>[0];

interface SearchMatch {
  page: number;
  itemIndex: number;
  k: number;
}

function findOccurrences(haystack: string, needle: string): number[] {
  const hits: number[] = [];
  let from = 0;
  for (;;) {
    const i = haystack.indexOf(needle, from);
    if (i === -1) return hits;
    hits.push(i);
    from = i + needle.length;
  }
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export default function LibraryPdfPane({ fileUrl, scrollTarget, onPageChange }: LibraryPdfPaneProps) {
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  // Bumped on every next/prev/typing action so the scroll-to-match effect
  // re-runs even when the active match itself didn't change (e.g. a single hit).
  const [jumpNonce, setJumpNonce] = useState(0);
  // Per page, the text of each pdf.js text item (indexed like the text layer's
  // itemIndex) — extracted once, the first time search is opened.
  const [pageTexts, setPageTexts] = useState<string[][] | null>(null);
  const pdfRef = useRef<PdfDoc | null>(null);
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
    onPageChange?.(currentPage);
  }, [currentPage, onPageChange]);

  useEffect(() => {
    if (!scrollTarget) return;
    const container = scrollContainerRef.current;
    const page = pageRefs.current[scrollTarget.pageNumber];
    if (!container || !page) return;
    // Page badges can be clicked while this pane is collapsed to 0 width
    // (패널 전체화면): scroll the container directly and instantly then, since
    // a smooth scrollIntoView doesn't take effect in a 0-width pane, and tell
    // SplitLayout this is a deliberate jump so it doesn't restore the old
    // position when the pane is shown again.
    const hidden = container.clientWidth === 0;
    const top = container.scrollTop + page.getBoundingClientRect().top - container.getBoundingClientRect().top;
    // nonce 0 is the page a document was opened at (?page=N): land there
    // directly rather than animating through every page before it.
    container.scrollTo({ top, behavior: hidden || scrollTarget.nonce === 0 ? "auto" : "smooth" });
    container.dispatchEvent(new Event(SCROLL_ANCHOR_RESET_EVENT, { bubbles: true }));
    // numPages/pageSize: a target set before the PDF finished loading
    // (opening a document at ?page=N) has no page element yet, and then
    // placeholders sized for a portrait page until page 1's real size
    // arrives — so retry at each of those steps.
  }, [scrollTarget, numPages, pageSize]);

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

  const termLower = query.trim().toLowerCase();

  const matches = useMemo<SearchMatch[]>(() => {
    if (!searchOpen || !termLower || !pageTexts) return [];
    const found: SearchMatch[] = [];
    pageTexts.forEach((items, pageIdx) => {
      items.forEach((str, itemIndex) => {
        findOccurrences(str.toLowerCase(), termLower).forEach((_, k) => {
          found.push({ page: pageIdx + 1, itemIndex, k });
        });
      });
    });
    return found;
  }, [searchOpen, termLower, pageTexts]);

  const active = matches.length > 0 ? matches[Math.min(activeIdx, matches.length - 1)] : null;
  const activePage = active?.page;
  const activeItem = active?.itemIndex;
  const activeK = active?.k;
  const hasMatches = matches.length > 0;

  // Passed to every rendered page's text layer so hits get wrapped in <mark>;
  // undefined (no re-render of any text layer) whenever search isn't in use.
  const textRenderer = useMemo<TextRenderer | undefined>(() => {
    if (!searchOpen || !termLower || !hasMatches) return undefined;
    return ({ str, pageNumber, itemIndex }) => {
      const hits = findOccurrences(str.toLowerCase(), termLower);
      if (hits.length === 0) return escapeHtml(str);
      let html = "";
      let last = 0;
      hits.forEach((start, k) => {
        const end = start + termLower.length;
        const isActive = pageNumber === activePage && itemIndex === activeItem && k === activeK;
        html += `${escapeHtml(str.slice(last, start))}<mark class="${isActive ? "pdf-mark-active" : ""}" data-item="${itemIndex}" data-k="${k}">${escapeHtml(str.slice(start, end))}</mark>`;
        last = end;
      });
      return html + escapeHtml(str.slice(last));
    };
  }, [searchOpen, termLower, hasMatches, activePage, activeItem, activeK]);

  // Pages render lazily, so the target page's text layer (and its <mark>)
  // may not exist yet: bring the page into view first, then keep looking for
  // the active mark until it shows up and center it.
  useEffect(() => {
    if (!searchOpen || activePage === undefined) return;
    const pageEl = pageRefs.current[activePage];
    if (!pageEl) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    const seek = () => {
      const mark = pageEl.querySelector(`mark.pdf-mark-active[data-item="${activeItem}"][data-k="${activeK}"]`);
      if (mark) {
        mark.scrollIntoView({ block: "center", inline: "center" });
        return;
      }
      if (tries === 0) pageEl.scrollIntoView({ block: "start" });
      if (++tries < 40) timer = setTimeout(seek, 100);
    };
    seek();
    return () => clearTimeout(timer);
  }, [searchOpen, activePage, activeItem, activeK, jumpNonce]);

  function toggleSearch() {
    if (searchOpen) {
      setSearchOpen(false);
      return;
    }
    setSearchOpen(true);
    const pdf = pdfRef.current;
    if (pageTexts || !pdf) return;
    Promise.all(
      Array.from({ length: pdf.numPages }, async (_, i) => {
        const content = await (await pdf.getPage(i + 1)).getTextContent();
        return content.items.map((item) => ("str" in item ? item.str : ""));
      }),
    )
      .then(setPageTexts)
      .catch(() => setPageTexts([]));
  }

  function stepMatch(delta: number) {
    if (matches.length === 0) return;
    setActiveIdx((i) => (Math.min(i, matches.length - 1) + delta + matches.length) % matches.length);
    setJumpNonce((n) => n + 1);
  }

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
        <span className="text-neutral-700">|</span>
        <button
          onClick={toggleSearch}
          className={`rounded p-1 hover:bg-neutral-800 ${searchOpen ? "bg-neutral-800 text-neutral-100" : ""}`}
          aria-label="PDF에서 찾기"
          title="PDF에서 찾기"
        >
          <SearchIcon className="h-4 w-4" />
        </button>
      </div>
      {searchOpen && (
        <div className="flex shrink-0 items-center gap-2 border-b border-neutral-800 px-3 py-1.5 text-sm">
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
              setJumpNonce((n) => n + 1);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                stepMatch(e.shiftKey ? -1 : 1);
              }
              if (e.key === "Escape") setSearchOpen(false);
            }}
            placeholder="PDF에서 찾기"
            className="min-w-0 flex-1 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-100 outline-none placeholder:text-neutral-600 focus:border-neutral-500"
          />
          <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-neutral-500">
            {!termLower
              ? ""
              : !pageTexts
                ? "준비 중..."
                : hasMatches
                  ? `${Math.min(activeIdx, matches.length - 1) + 1} / ${matches.length}`
                  : "결과 없음"}
          </span>
          <button
            onClick={() => stepMatch(-1)}
            disabled={!hasMatches}
            className="shrink-0 rounded px-1.5 py-0.5 text-neutral-400 hover:bg-neutral-800 disabled:opacity-30"
            aria-label="이전 결과"
          >
            ↑
          </button>
          <button
            onClick={() => stepMatch(1)}
            disabled={!hasMatches}
            className="shrink-0 rounded px-1.5 py-0.5 text-neutral-400 hover:bg-neutral-800 disabled:opacity-30"
            aria-label="다음 결과"
          >
            ↓
          </button>
          <button
            onClick={() => setSearchOpen(false)}
            className="shrink-0 rounded p-1 text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200"
            aria-label="검색 닫기"
          >
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <div ref={scrollContainerRef} data-scroll-anchor className="flex-1 overflow-auto">
        <div className="flex flex-col gap-4 p-4">
          {loadError ? (
            <p className="text-sm text-red-400">{loadError}</p>
          ) : (
            <Document
              file={fileUrl}
              onLoadSuccess={(pdf) => {
                pdfRef.current = pdf;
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
                    textRenderer={textRenderer}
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
