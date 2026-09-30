"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

interface SplitLayoutProps {
  left: ReactNode;
  right: ReactNode;
}

interface ScrollAnchor {
  el: Element;
  // For an element straddling the top edge, how much of it was scrolled
  // past, as a fraction of its height — a px offset would overshoot once the
  // element re-wraps shorter. For an element below the edge, a px gap.
  hiddenFraction: number | null;
  gap: number;
}

// Scroll containers inside either pane opt in with `data-scroll-anchor`, and
// dispatch this (bubbling) from the container after a deliberate jump so the
// position saved before a width change isn't restored over it.
export const SCROLL_ANCHOR_RESET_EVENT = "scrollanchorreset";

const ANCHOR_CANDIDATES = "h1, h2, h3, h4, p, li, pre, table, [data-page-number]";

// The innermost element straddling the container's top edge (candidates come
// in document order, so a descendant always follows its ancestor) — an outer
// one like a list item holding a whole sub-list would change height when the
// text re-wraps, so keeping *its* offset wouldn't keep the visible line in place.
function captureAnchor(container: HTMLElement): ScrollAnchor | null {
  const top = container.getBoundingClientRect().top;
  let straddling: ScrollAnchor | null = null;
  for (const el of container.querySelectorAll(ANCHOR_CANDIDATES)) {
    const rect = el.getBoundingClientRect();
    if (rect.height === 0 || rect.bottom <= top + 1) continue;
    if (rect.top <= top) {
      straddling = { el, hiddenFraction: (top - rect.top) / rect.height, gap: 0 };
      continue;
    }
    return straddling ?? { el, hiddenFraction: null, gap: rect.top - top };
  }
  return straddling;
}

function restoreAnchor(container: HTMLElement, anchor: ScrollAnchor) {
  const top = container.getBoundingClientRect().top;
  const rect = anchor.el.getBoundingClientRect();
  const desiredTop = anchor.hiddenFraction === null ? top + anchor.gap : top - anchor.hiddenFraction * rect.height;
  container.scrollTop += rect.top - desiredTop;
}

export default function SplitLayout({ left, right }: SplitLayoutProps) {
  const [leftPercent, setLeftPercent] = useState(52);
  const containerRef = useRef<HTMLDivElement>(null);
  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  // Changing a pane's width re-wraps its text, and scrollTop is kept in px,
  // so the same offset lands on different content — worst when a pane goes
  // to 0 width (PDF/패널 전체화면) and back, and iOS Safari has no native
  // scroll anchoring to compensate. Remember which element was at the top of
  // each scroll container while its pane was visible, and put it back there
  // after every width change.
  const anchorsRef = useRef(new Map<HTMLElement, ScrollAnchor>());

  function paneScrollers(pane: HTMLDivElement | null) {
    return pane ? Array.from(pane.querySelectorAll<HTMLElement>("[data-scroll-anchor]")) : [];
  }

  function changeLeftPercent(next: number) {
    const panes: [HTMLDivElement | null, boolean][] = [
      [leftPaneRef.current, leftPercent > 0],
      [rightPaneRef.current, leftPercent < 100],
    ];
    for (const [pane, visible] of panes) {
      // A 0-width pane's layout is meaningless; keep the anchor it had
      // while it was last visible.
      if (!visible) continue;
      for (const scroller of paneScrollers(pane)) {
        const anchor = captureAnchor(scroller);
        if (anchor) anchorsRef.current.set(scroller, anchor);
        else anchorsRef.current.delete(scroller);
      }
    }
    setLeftPercent(next);
  }

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const anchors = anchorsRef.current;
    const onReset = (e: Event) => anchors.delete(e.target as HTMLElement);
    container.addEventListener(SCROLL_ANCHOR_RESET_EVENT, onReset);
    return () => container.removeEventListener(SCROLL_ANCHOR_RESET_EVENT, onReset);
  }, []);

  useLayoutEffect(() => {
    const panes: [HTMLDivElement | null, boolean][] = [
      [leftPaneRef.current, leftPercent > 0],
      [rightPaneRef.current, leftPercent < 100],
    ];
    for (const [pane, visible] of panes) {
      if (!visible) continue;
      for (const scroller of paneScrollers(pane)) {
        const anchor = anchorsRef.current.get(scroller);
        if (!anchor || !anchor.el.isConnected) continue;
        restoreAnchor(scroller, anchor);
      }
    }
  }, [leftPercent]);

  function updateFromClientX(clientX: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    changeLeftPercent(Math.min(95, Math.max(5, pct)));
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-center gap-1 border-b border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-400">
        <button onClick={() => changeLeftPercent(100)} className="rounded px-2 py-1 hover:bg-neutral-800 hover:text-neutral-100">
          PDF 전체화면
        </button>
        <button onClick={() => changeLeftPercent(52)} className="rounded px-2 py-1 hover:bg-neutral-800 hover:text-neutral-100">
          균등 분할
        </button>
        <button onClick={() => changeLeftPercent(0)} className="rounded px-2 py-1 hover:bg-neutral-800 hover:text-neutral-100">
          패널 전체화면
        </button>
      </div>
      {/* min-w-0 here (and on every flex ancestor up to DocumentViewer's row)
          matters once either pane holds something wide — a table, a landscape
          PDF page. A flex item's default min-width is its content's min-content
          size, not 0; without overriding that, this row refuses to shrink below
          that width and the leftPercent/rightPercent split gets computed
          against that inflated width instead of the real viewport, pushing the
          right pane off-screen when the window narrows. */}
      <div ref={containerRef} className="flex min-h-0 min-w-0 flex-1">
        {/* Both panes stay mounted at all times (width can go to 0) so that
            switching presets never discards PageViewer's in-progress cache. */}
        <div ref={leftPaneRef} style={{ width: `${leftPercent}%` }} className="h-full min-w-0 overflow-hidden">
          {left}
        </div>
        {leftPercent > 0 && leftPercent < 100 && (
          <div
            role="separator"
            aria-orientation="vertical"
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (e.buttons !== 1) return;
              updateFromClientX(e.clientX);
            }}
            className="w-1.5 shrink-0 cursor-col-resize touch-none bg-neutral-800 hover:bg-blue-600 active:bg-blue-500"
          />
        )}
        <div ref={rightPaneRef} style={{ width: `${100 - leftPercent}%` }} className="h-full min-w-0 overflow-hidden">
          {right}
        </div>
      </div>
    </div>
  );
}
