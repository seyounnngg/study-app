"use client";

import { useState } from "react";
import Markdown from "@/components/Markdown";
import RegenerateButton from "@/components/RegenerateButton";
import SummaryView from "@/components/SummaryView";
import type { DocumentStatus, DocumentSummary, Section, SectionExplain } from "@/lib/library/types";
import type { ExtractedPage } from "@/lib/pdf/extractPages";

interface SectionListProps {
  docId: string;
  pages: ExtractedPage[];
  sections: Section[];
  status: DocumentStatus;
  error?: string;
  pageCount: number;
  translatedPageCount: number;
  summary?: DocumentSummary;
  onSummaryReady: (summary: DocumentSummary) => void;
  onJumpToPage: (pageNumber: number) => void;
  onSectionReplaced: (oldId: string, section: Section) => void;
}

type ListItem =
  | { type: "section"; firstPage: number; section: Section }
  | { type: "scanned"; firstPage: number; pageNumber: number };

function buildItems(pages: ExtractedPage[], sections: Section[]): ListItem[] {
  const items: ListItem[] = [
    ...sections.map((section) => ({
      type: "section" as const,
      firstPage: Math.min(...section.pages),
      section,
    })),
    ...pages
      .filter((p) => p.scanned)
      .map((p) => ({ type: "scanned" as const, firstPage: p.pageNumber, pageNumber: p.pageNumber })),
  ];
  return items.sort((a, b) => a.firstPage - b.firstPage);
}

function PageBadges({ pages, onJumpToPage }: { pages: number[]; onJumpToPage: (n: number) => void }) {
  return (
    <span className="flex flex-wrap gap-1">
      {pages.map((n) => (
        <button
          key={n}
          onClick={() => onJumpToPage(n)}
          className="rounded bg-neutral-800 px-1.5 py-0.5 text-xs text-neutral-300 hover:bg-neutral-700"
        >
          p.{n}
        </button>
      ))}
    </span>
  );
}

// Older translations collected diagram labels into a "*그림: …*" line; the
// prompt no longer produces them, and this hides the ones already saved.
function stripFigureLines(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^\s*[*_]?\s*그림\s*:/.test(line))
    .join("\n");
}

function SectionCard({
  docId,
  section,
  busy,
  onJumpToPage,
  onSectionReplaced,
}: {
  docId: string;
  section: Section;
  busy: boolean;
  onJumpToPage: (n: number) => void;
  onSectionReplaced: (oldId: string, section: Section) => void;
}) {
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  // Explanations batch-generated during translation arrive through the
  // polled `section` prop, so fall back to it rather than snapshotting it.
  const [fetchedExplain, setExplain] = useState<SectionExplain | undefined>();
  const explain = fetchedExplain ?? section.explain;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleToggle() {
    const next = !expanded;
    setExpanded(next);
    if (!next || explain || loading) return;

    setLoading(true);
    setError(null);
    fetch(`/api/library/documents/${docId}/sections/${section.id}/explain`, { method: "POST" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "요청에 실패했습니다.");
        return data;
      })
      .then((data) => setExplain(data.section.explain))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }

  function handleRegenerate() {
    if (regenerating) return;
    setRegenerating(true);
    setRegenError(null);
    fetch(`/api/library/documents/${docId}/sections/${section.id}/retranslate`, { method: "POST" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "다시 생성에 실패했습니다.");
        onSectionReplaced(section.id, data.section);
      })
      .catch((err) => setRegenError(err instanceof Error ? err.message : String(err)))
      .finally(() => setRegenerating(false));
  }

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        {section.title && <h2 className="min-w-0 text-sm font-medium text-neutral-200">{section.title}</h2>}
        <PageBadges pages={section.pages} onJumpToPage={onJumpToPage} />
        <RegenerateButton onClick={handleRegenerate} loading={regenerating} disabled={busy} title="이 블록만 다시 생성" />
      </div>
      {regenError && <p className="text-xs text-red-400">{regenError}</p>}

      <div className="rounded-lg border border-neutral-800 bg-neutral-900/60 p-3">
        <Markdown className="translation-body">{stripFigureLines(section.translatedText)}</Markdown>
        <p className="mt-1 text-xs text-neutral-600">
          {section.translateMeta.provider} · {section.translateMeta.durationMs}ms
          {section.translateMeta.fallbackReason && (
            <span className="mt-0.5 block text-amber-500/80">{section.translateMeta.fallbackReason}</span>
          )}
        </p>
      </div>

      <div className="overflow-hidden rounded-lg border border-neutral-800">
        <button
          onClick={handleToggle}
          className="flex w-full items-center justify-between bg-neutral-900/60 px-3 py-2.5 text-left hover:bg-neutral-900"
        >
          <span className="flex items-center gap-2 text-sm text-neutral-200">
            <span aria-hidden>🔍</span> 쉬운 설명
          </span>
          <span className="text-neutral-500">{expanded ? "▲" : "▼"}</span>
        </button>
        {expanded && (
          <div className="border-t border-neutral-800 bg-neutral-950 p-3">
            {error ? (
              <p className="text-sm text-red-400">{error}</p>
            ) : loading && !explain ? (
              <p className="text-sm text-neutral-500">쉬운 설명 생성 중...</p>
            ) : explain ? (
              <div>
                <Markdown>{explain.text}</Markdown>
                <p className="mt-1 text-xs text-neutral-600">
                  {explain.provider} · {explain.durationMs}ms
                </p>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

export default function SectionList({
  docId,
  pages,
  sections,
  status,
  error,
  pageCount,
  translatedPageCount,
  summary,
  onSummaryReady,
  onJumpToPage,
  onSectionReplaced,
}: SectionListProps) {
  const items = buildItems(pages, sections);

  return (
    <div className="flex h-full flex-col bg-neutral-950">
      <div data-scroll-anchor className="flex-1 space-y-5 overflow-auto p-4">
        <SummaryView docId={docId} summary={summary} status={status} onSummaryReady={onSummaryReady} />

        {items.map((item) =>
          item.type === "section" ? (
            <SectionCard
              key={item.section.id}
              docId={docId}
              section={item.section}
              busy={status === "translating"}
              onJumpToPage={onJumpToPage}
              onSectionReplaced={onSectionReplaced}
            />
          ) : (
            <p key={`scanned-${item.pageNumber}`} className="text-sm text-amber-500">
              p.{item.pageNumber}: 읽을 수 있는 글자가 없는 페이지예요 (그림만 있거나 글자를 인식하지 못했어요).
            </p>
          ),
        )}

        {status === "translating" && (
          <p className="text-sm text-neutral-500">
            번역 중... ({translatedPageCount}/{pageCount} 페이지)
          </p>
        )}
        {status === "error" && <p className="text-sm text-red-400">문서 처리 중 오류가 발생했습니다: {error}</p>}
      </div>
    </div>
  );
}
