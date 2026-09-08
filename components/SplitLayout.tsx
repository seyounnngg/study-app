"use client";

import { useRef, useState, type ReactNode } from "react";

interface SplitLayoutProps {
  left: ReactNode;
  right: ReactNode;
}

export default function SplitLayout({ left, right }: SplitLayoutProps) {
  const [leftPercent, setLeftPercent] = useState(52);
  const containerRef = useRef<HTMLDivElement>(null);

  function updateFromClientX(clientX: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setLeftPercent(Math.min(95, Math.max(5, pct)));
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-center gap-1 border-b border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-400">
        <button onClick={() => setLeftPercent(100)} className="rounded px-2 py-1 hover:bg-neutral-800 hover:text-neutral-100">
          PDF 전체화면
        </button>
        <button onClick={() => setLeftPercent(52)} className="rounded px-2 py-1 hover:bg-neutral-800 hover:text-neutral-100">
          균등 분할
        </button>
        <button onClick={() => setLeftPercent(0)} className="rounded px-2 py-1 hover:bg-neutral-800 hover:text-neutral-100">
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
        <div style={{ width: `${leftPercent}%` }} className="h-full min-w-0 overflow-hidden">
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
        <div style={{ width: `${100 - leftPercent}%` }} className="h-full min-w-0 overflow-hidden">
          {right}
        </div>
      </div>
    </div>
  );
}
