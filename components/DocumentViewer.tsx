"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import SplitLayout from "@/components/SplitLayout";
import SectionList from "@/components/SectionList";
import AiTutorPanel from "@/components/AiTutorPanel";
import ConceptsPanel from "@/components/ConceptsPanel";
import { SparkleIcon } from "@/components/icons";
import type { ScrollTarget } from "@/components/LibraryPdfPane";
import type { Concept, DocumentDetail, DocumentSummary, Section } from "@/lib/library/types";

const LibraryPdfPane = dynamic(() => import("@/components/LibraryPdfPane"), { ssr: false });

const POLL_INTERVAL_MS = 3000;

type RightTab = "translate" | "concepts" | "tutor";

interface SelectionQuote {
  text: string;
  x: number;
  y: number;
}

// Lets the user drag-select text anywhere inside `containerRef` (both the
// PDF pane and the translated-text pane) and surfaces a floating "AI 튜터에게
// 묻기" trigger point near the selection. A plain click (no drag) naturally
// collapses the selection, which is what hides the button again.
function useSelectionQuote(containerRef: RefObject<HTMLDivElement | null>) {
  const [selection, setSelection] = useState<SelectionQuote | null>(null);

  useEffect(() => {
    function handleMouseUp() {
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? "";
      if (!sel || sel.rangeCount === 0 || !text) {
        setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const container = containerRef.current;
      if (!container || !container.contains(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      setSelection({ text, x: rect.left + rect.width / 2, y: rect.top });
    }
    document.addEventListener("mouseup", handleMouseUp);
    return () => document.removeEventListener("mouseup", handleMouseUp);
  }, [containerRef]);

  return { selection, clear: () => setSelection(null) };
}

// 정리본 내보내기: summary + concepts (+ the full translation) as a .md
// download, or a print page whose dialog can "PDF로 저장".
function ExportMenu({ docId }: { docId: string }) {
  const [open, setOpen] = useState(false);
  const item = "block w-full px-3.5 py-2.5 text-left text-sm text-neutral-200 hover:bg-neutral-800/80";
  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="whitespace-nowrap rounded border border-neutral-700 px-2.5 py-1 text-xs text-neutral-400 hover:bg-neutral-900"
        title="요약·개념·번역을 파일로 내보내기"
      >
        내보내기
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1.5 w-52 overflow-hidden rounded-xl border border-white/[0.08] bg-neutral-900 shadow-xl shadow-black/40">
            <a href={`/api/library/documents/${docId}/export?scope=notes`} onClick={() => setOpen(false)} className={item}>
              요약·개념 (.md)
            </a>
            <a href={`/api/library/documents/${docId}/export?scope=full`} onClick={() => setOpen(false)} className={item}>
              전체 + 번역·쉬운 설명 (.md)
            </a>
            <a
              href={`/library/${docId}/print`}
              target="_blank"
              rel="noreferrer"
              onClick={() => setOpen(false)}
              className={item}
            >
              인쇄 / PDF로 저장
            </a>
          </div>
        </>
      )}
    </div>
  );
}

export default function DocumentViewer({
  docId,
  initialPage,
  initialTab,
}: {
  docId: string;
  initialPage?: number;
  initialTab?: RightTab;
}) {
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Applied by the PDF pane as soon as the document has loaded.
  const [scrollTarget, setScrollTarget] = useState<ScrollTarget | null>(
    initialPage ? { pageNumber: initialPage, nonce: 0 } : null,
  );
  const [viewedPage, setViewedPage] = useState(1);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [pollNonce, setPollNonce] = useState(0);
  const [rightTab, setRightTab] = useState<RightTab>(initialTab ?? "translate");
  const [tutorFocusRequest, setTutorFocusRequest] = useState(0);
  function openTutor() {
    setRightTab("tutor");
    setTutorFocusRequest((n) => n + 1);
  }
  // Leaving the tutor tab only hides it (visibility), so the question box
  // would keep focus and silently swallow typing — let go of it.
  function openTab(tab: "translate" | "concepts") {
    if (rightTab === "tutor") (document.activeElement as HTMLElement | null)?.blur();
    setRightTab(tab);
  }
  const [pendingQuote, setPendingQuote] = useState<string | null>(null);
  const [generatingConcepts, setGeneratingConcepts] = useState(false);
  const [conceptsError, setConceptsError] = useState<string | null>(null);
  const nonceRef = useRef(0);
  const selectableRef = useRef<HTMLDivElement>(null);
  const { selection, clear: clearSelection } = useSelectionQuote(selectableRef);

  const handleSummaryReady = useCallback((summary: DocumentSummary) => {
    setDetail((prev) => (prev ? { ...prev, meta: { ...prev.meta, summary } } : prev));
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll() {
      try {
        const res = await fetch(`/api/library/documents/${docId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "문서를 불러오지 못했습니다.");
        if (cancelled) return;
        setDetail(data);
        if (data.meta.status === "translating") {
          timer = setTimeout(poll, POLL_INTERVAL_MS);
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : String(err));
      }
    }

    poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [docId, pollNonce]);

  function handleJumpToPage(pageNumber: number) {
    nonceRef.current += 1;
    setScrollTarget({ pageNumber, nonce: nonceRef.current });
  }

  function handleAskTutor() {
    if (!selection) return;
    setPendingQuote(selection.text);
    openTutor();
    clearSelection();
    window.getSelection()?.removeAllRanges();
  }

  function startRename() {
    if (!detail) return;
    setNameDraft(detail.meta.name);
    setEditingName(true);
  }

  function saveRename() {
    setEditingName(false);
    if (!detail || !nameDraft.trim() || nameDraft.trim() === detail.meta.name) return;
    const name = nameDraft.trim();
    setDetail((prev) => (prev ? { ...prev, meta: { ...prev.meta, name } } : prev));
    fetch(`/api/library/documents/${docId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).catch(() => {});
  }

  function handleRetranslate() {
    if (!detail) return;
    if (!confirm("번역과 요약을 처음부터 다시 생성할까요? 지금까지의 결과는 사라져요.")) return;
    setDetail((prev) =>
      prev ? { ...prev, sections: [], meta: { ...prev.meta, status: "translating", summary: undefined } } : prev,
    );
    fetch(`/api/library/documents/${docId}/retranslate`, { method: "POST" })
      .then(() => setPollNonce((n) => n + 1))
      .catch(() => {});
  }

  function handleGenerateConcepts(force: boolean) {
    if (generatingConcepts) return;
    if (force && !confirm("개념을 처음부터 다시 생성할까요? 지금까지의 결과는 사라져요.")) return;
    setGeneratingConcepts(true);
    setConceptsError(null);
    fetch(`/api/library/documents/${docId}/concepts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "개념 생성에 실패했습니다.");
        setDetail((prev) => (prev ? { ...prev, concepts: data } : prev));
      })
      .catch((err) => setConceptsError(err instanceof Error ? err.message : String(err)))
      .finally(() => setGeneratingConcepts(false));
  }

  function handleSectionReplaced(oldId: string, section: Section) {
    setDetail((prev) =>
      prev ? { ...prev, sections: prev.sections.map((s) => (s.id === oldId ? section : s)) } : prev,
    );
  }

  function handleConceptReplaced(concept: Concept) {
    setDetail((prev) =>
      prev?.concepts
        ? { ...prev, concepts: { ...prev.concepts, concepts: prev.concepts.concepts.map((c) => (c.id === concept.id ? concept : c)) } }
        : prev,
    );
  }

  function handleTutorThreadsChange(threads: DocumentDetail["tutorThreads"]) {
    setDetail((prev) => (prev ? { ...prev, tutorThreads: threads } : prev));
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-950 p-4 text-red-400">
        {loadError}
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-neutral-950 p-4 text-neutral-500">
        불러오는 중...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-neutral-950 text-neutral-100">
      <header className="flex shrink-0 items-center gap-3 border-b border-neutral-800 px-4 py-3">
        <Link
          href={detail.meta.folderId ? `/?folderId=${detail.meta.folderId}` : "/"}
          className="shrink-0 whitespace-nowrap text-sm text-neutral-500 hover:text-neutral-300"
        >
          ← 자료실
        </Link>
        {editingName ? (
          <input
            autoFocus
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={saveRename}
            onKeyDown={(e) => e.key === "Enter" && saveRename()}
            className="min-w-0 flex-1 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-lg font-semibold"
          />
        ) : (
          <h1 onClick={startRename} className="min-w-0 flex-1 truncate cursor-pointer text-lg font-semibold hover:underline">
            {detail.meta.name}
          </h1>
        )}
        <ExportMenu docId={docId} />
      </header>

      <div ref={selectableRef} className="flex min-h-0 min-w-0 flex-1">
        <SplitLayout
          left={
            <LibraryPdfPane
              fileUrl={`/api/library/documents/${docId}/file`}
              scrollTarget={scrollTarget}
              onPageChange={setViewedPage}
            />
          }
          right={
            <div className="flex h-full flex-col bg-neutral-950">
              {/* overflow-x-auto + shrink-0/whitespace-nowrap on each button:
                  a narrow pane should let this row scroll sideways rather
                  than squeeze each label's text down until it wraps
                  mid-word. */}
              <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/[0.06] px-3 py-2">
                <button
                  onClick={() => openTab("translate")}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    rightTab === "translate" ? "bg-white/[0.08] text-neutral-100" : "text-neutral-500 hover:text-neutral-300"
                  }`}
                >
                  설명
                </button>
                <button
                  onClick={() => openTab("concepts")}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    rightTab === "concepts" ? "bg-white/[0.08] text-neutral-100" : "text-neutral-500 hover:text-neutral-300"
                  }`}
                >
                  개념
                </button>
                <button
                  onClick={openTutor}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    rightTab === "tutor" ? "bg-white/[0.08] text-neutral-100" : "text-neutral-500 hover:text-neutral-300"
                  }`}
                >
                  <SparkleIcon className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                  AI 튜터
                </button>

                {rightTab === "translate" && (
                  <button
                    onClick={handleRetranslate}
                    disabled={detail.meta.status === "translating"}
                    className="ml-auto shrink-0 whitespace-nowrap rounded border border-neutral-700 px-2.5 py-1 text-xs text-neutral-400 hover:bg-neutral-900 disabled:opacity-40"
                    title="번역과 요약을 처음부터 다시 생성합니다"
                  >
                    ↻ 다시 생성
                  </button>
                )}
                {rightTab === "concepts" && detail.concepts && (
                  <button
                    onClick={() => handleGenerateConcepts(true)}
                    disabled={generatingConcepts}
                    className="ml-auto shrink-0 whitespace-nowrap rounded border border-neutral-700 px-2.5 py-1 text-xs text-neutral-400 hover:bg-neutral-900 disabled:opacity-40"
                    title="개념을 처음부터 다시 생성합니다"
                  >
                    ↻ 다시 생성
                  </button>
                )}
              </div>
              {/* All three stay mounted and stacked (never `display:none`,
                  which resets scrollTop in this browser even without
                  unmounting) so switching tabs preserves each one's scroll
                  position. `visibility` keeps the box — and its scroll
                  offset — intact while just skipping the paint. */}
              <div className="relative min-h-0 flex-1">
                <div className={`absolute inset-0 ${rightTab === "translate" ? "visible" : "invisible"}`}>
                  <SectionList
                    docId={docId}
                    pages={detail.pages}
                    sections={detail.sections}
                    status={detail.meta.status}
                    error={detail.meta.error}
                    pageCount={detail.meta.pageCount}
                    translatedPageCount={detail.translatedPageCount}
                    summary={detail.meta.summary}
                    onSummaryReady={handleSummaryReady}
                    onJumpToPage={handleJumpToPage}
                    onSectionReplaced={handleSectionReplaced}
                  />
                </div>
                <div className={`absolute inset-0 ${rightTab === "concepts" ? "visible" : "invisible"}`}>
                  <ConceptsPanel
                    docId={docId}
                    concepts={detail.concepts}
                    generating={generatingConcepts}
                    error={conceptsError}
                    onGenerate={() => handleGenerateConcepts(false)}
                    onJumpToPage={handleJumpToPage}
                    onConceptReplaced={handleConceptReplaced}
                  />
                </div>
                <div className={`absolute inset-0 ${rightTab === "tutor" ? "visible" : "invisible"}`}>
                  <AiTutorPanel
                    docId={docId}
                    quote={pendingQuote}
                    onClearQuote={() => setPendingQuote(null)}
                    initialThreads={detail.tutorThreads}
                    onThreadsChange={handleTutorThreadsChange}
                    currentPage={viewedPage}
                    onJumpToPage={handleJumpToPage}
                    focusRequest={tutorFocusRequest}
                  />
                </div>
              </div>
            </div>
          }
        />
      </div>

      {selection && (
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={handleAskTutor}
          style={{ left: selection.x, top: Math.max(selection.y - 44, 8) }}
          className="fixed z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/10 bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-100 shadow-xl shadow-black/50 transition-colors hover:bg-neutral-800"
        >
          <SparkleIcon className="h-3.5 w-3.5 text-indigo-400" />
          AI 튜터에게 묻기
        </button>
      )}
    </div>
  );
}
