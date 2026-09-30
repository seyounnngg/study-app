"use client";

import { useState } from "react";
import Markdown from "@/components/Markdown";
import RegenerateButton from "@/components/RegenerateButton";
import { SparkleIcon } from "@/components/icons";
import type { ConceptsData } from "@/lib/library/types";

interface ConceptsPanelProps {
  docId: string;
  concepts: ConceptsData | null;
  generating: boolean;
  error: string | null;
  onGenerate: () => void;
  onJumpToPage: (pageNumber: number) => void;
  onConceptReplaced: (concept: ConceptsData["concepts"][number]) => void;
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

function ConceptCard({
  docId,
  concept,
  onJumpToPage,
  onConceptReplaced,
}: {
  docId: string;
  concept: ConceptsData["concepts"][number];
  onJumpToPage: (n: number) => void;
  onConceptReplaced: (concept: ConceptsData["concepts"][number]) => void;
}) {
  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);

  function handleRegenerate() {
    if (regenerating) return;
    setRegenerating(true);
    setRegenError(null);
    fetch(`/api/library/documents/${docId}/concepts/${concept.id}`, { method: "POST" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "다시 생성에 실패했습니다.");
        onConceptReplaced(data.concept);
      })
      .catch((err) => setRegenError(err instanceof Error ? err.message : String(err)))
      .finally(() => setRegenerating(false));
  }

  return (
    // The AI copies markdown/LaTeX straight from the translated slides into
    // these fields (tables, `$…$` math, **bold**), so they go through the
    // same Markdown renderer as the 설명 tab instead of being printed raw.
    <section className="flex min-w-0 flex-col gap-2 rounded-lg border border-neutral-800 bg-neutral-900/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium text-neutral-100">{concept.title}</h3>
        <PageBadges pages={concept.pages} onJumpToPage={onJumpToPage} />
        <RegenerateButton onClick={handleRegenerate} loading={regenerating} title="이 개념만 다시 생성" />
      </div>
      {regenError && <p className="text-xs text-red-400">{regenError}</p>}

      {concept.body && <Markdown>{concept.body}</Markdown>}

      {concept.keyPoints.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-medium text-neutral-500">핵심 포인트</p>
          <ul className="list-disc space-y-0.5 pl-4 text-sm text-neutral-300 marker:text-neutral-600">
            {concept.keyPoints.map((point, i) => (
              <li key={i} className="[&_p]:my-0">
                <Markdown>{point}</Markdown>
              </li>
            ))}
          </ul>
        </div>
      )}

      {concept.example && (
        <div>
          <p className="mb-1 text-xs font-medium text-neutral-500">예시</p>
          <Markdown>{concept.example}</Markdown>
        </div>
      )}

      {concept.misconception && (
        <div>
          <p className="mb-1 text-xs font-medium text-neutral-500">자주 혼동되는 점</p>
          <Markdown>{concept.misconception}</Markdown>
        </div>
      )}
    </section>
  );
}

export default function ConceptsPanel({
  docId,
  concepts,
  generating,
  error,
  onGenerate,
  onJumpToPage,
  onConceptReplaced,
}: ConceptsPanelProps) {
  const [localError, setLocalError] = useState<string | null>(null);
  const shownError = error ?? localError;

  if (generating) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-neutral-500">
        <SparkleIcon className="h-6 w-6 animate-pulse text-neutral-500" />
        <p className="text-sm">개념을 정리하는 중...</p>
      </div>
    );
  }

  if (!concepts) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center">
        <SparkleIcon className="h-6 w-6 text-neutral-500" />
        <p className="text-sm text-neutral-500">문서 내용을 바탕으로 핵심 개념을 정리해드려요.</p>
        {shownError && <p className="text-sm text-red-400">{shownError}</p>}
        <button
          onClick={() => {
            setLocalError(null);
            onGenerate();
          }}
          className="rounded-lg bg-white px-4 py-2 text-sm font-medium text-neutral-900 shadow-sm transition-colors hover:bg-neutral-200"
        >
          개념 생성하기
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-neutral-950">
      <div data-scroll-anchor className="flex-1 space-y-4 overflow-auto p-4">
        {shownError && <p className="text-sm text-red-400">{shownError}</p>}
        {concepts.concepts.map((concept) => (
          <ConceptCard
            key={concept.id}
            docId={docId}
            concept={concept}
            onJumpToPage={onJumpToPage}
            onConceptReplaced={onConceptReplaced}
          />
        ))}
        <p className="px-1 text-xs text-neutral-600">
          {concepts.meta.provider} · {concepts.meta.durationMs}ms
        </p>
      </div>
    </div>
  );
}
