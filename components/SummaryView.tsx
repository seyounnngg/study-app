"use client";

import { useEffect, useState } from "react";
import Markdown from "@/components/Markdown";
import type { DocumentStatus, DocumentSummary } from "@/lib/library/types";

const inFlight = new Map<string, Promise<DocumentSummary>>();

function fetchSummary(docId: string): Promise<DocumentSummary> {
  const existing = inFlight.get(docId);
  if (existing) return existing;
  const promise = fetch(`/api/library/documents/${docId}/summary`, { method: "POST" })
    .then(async (res) => {
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "요약 생성에 실패했습니다.");
      return data.summary as DocumentSummary;
    })
    .finally(() => inFlight.delete(docId));
  inFlight.set(docId, promise);
  return promise;
}

interface SummaryViewProps {
  docId: string;
  summary?: DocumentSummary;
  status: DocumentStatus;
  onSummaryReady: (summary: DocumentSummary) => void;
}

export default function SummaryView({ docId, summary, status, onSummaryReady }: SummaryViewProps) {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (summary || status !== "ready" || error) return;
    fetchSummary(docId)
      .then(onSummaryReady)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));
  }, [docId, summary, status, error, onSummaryReady]);

  const loading = !summary && !error && status === "ready";

  return (
    <section>
      <h2 className="mb-2 text-sm font-medium text-neutral-200">요약</h2>
      <div className="rounded-lg border border-neutral-800 bg-neutral-900/60 p-3">
        {status !== "ready" ? (
          <p className="text-sm text-neutral-500">번역이 끝나야 요약을 만들 수 있어요.</p>
        ) : error ? (
          <p className="text-sm text-red-400">{error}</p>
        ) : loading ? (
          <p className="text-sm text-neutral-500">요약 생성 중...</p>
        ) : summary ? (
          <div>
            <Markdown>{summary.text}</Markdown>
            <p className="mt-2 text-xs text-neutral-600">
              {summary.provider} · {summary.durationMs}ms
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
