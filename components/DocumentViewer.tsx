"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import SplitLayout from "@/components/SplitLayout";
import SectionList from "@/components/SectionList";
import type { ScrollTarget } from "@/components/LibraryPdfPane";
import type { DocumentDetail, DocumentSummary } from "@/lib/library/types";

const LibraryPdfPane = dynamic(() => import("@/components/LibraryPdfPane"), { ssr: false });

const POLL_INTERVAL_MS = 3000;

export default function DocumentViewer({ docId }: { docId: string }) {
  const [detail, setDetail] = useState<DocumentDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scrollTarget, setScrollTarget] = useState<ScrollTarget | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [pollNonce, setPollNonce] = useState(0);
  const nonceRef = useRef(0);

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
          className="text-sm text-neutral-500 hover:text-neutral-300"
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
            className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-lg font-semibold"
          />
        ) : (
          <h1 onClick={startRename} className="cursor-pointer text-lg font-semibold hover:underline">
            {detail.meta.name}
          </h1>
        )}
        <button
          onClick={handleRetranslate}
          disabled={detail.meta.status === "translating"}
          className="ml-auto rounded border border-neutral-700 px-2.5 py-1 text-xs text-neutral-400 hover:bg-neutral-900 disabled:opacity-40"
          title="번역과 요약을 처음부터 다시 생성합니다"
        >
          ↻ 전체 다시 생성
        </button>
      </header>

      <SplitLayout
        left={<LibraryPdfPane fileUrl={`/api/library/documents/${docId}/file`} scrollTarget={scrollTarget} />}
        right={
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
          />
        }
      />
    </div>
  );
}
