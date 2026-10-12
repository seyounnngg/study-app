"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileIcon } from "@/components/icons";
import type { SearchHit, SearchKind } from "@/lib/library/search";

const KIND_LABEL: Record<SearchKind, string> = {
  name: "문서",
  section: "설명",
  concept: "개념",
  original: "원문",
};

function hitHref(hit: SearchHit): string {
  const params = new URLSearchParams();
  if (hit.page) params.set("page", String(hit.page));
  if (hit.kind === "concept") params.set("tab", "concepts");
  const qs = params.toString();
  return `/library/${hit.docId}${qs ? `?${qs}` : ""}`;
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return <>{text}</>;
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const parts = text.split(new RegExp(`(${escaped.join("|")})`, "gi"));
  return (
    <>
      {parts.map((part, i) =>
        terms.includes(part.toLowerCase()) ? (
          <mark key={i} className="rounded-sm bg-amber-400/25 px-0.5 text-amber-100">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

// Results for the 자료실 search box: every document's translation, concepts
// and original text, grouped by document. Each hit opens that document at
// the matching page (and on the 개념 tab for concept hits).
export default function LibrarySearchResults({ query }: { query: string }) {
  const [result, setResult] = useState<{ query: string; hits: SearchHit[] } | null>(null);
  const trimmed = query.trim();
  const terms = trimmed.toLowerCase().split(/\s+/).filter(Boolean);

  useEffect(() => {
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/library/search?q=${encodeURIComponent(trimmed)}`).catch(() => null);
      const data = res?.ok ? await res.json() : { hits: [] };
      setResult({ query: trimmed, hits: data.hits ?? [] });
    }, 250);
    return () => clearTimeout(timer);
  }, [trimmed]);

  if (!result || result.query !== trimmed) {
    return <p className="py-10 text-center text-sm text-neutral-500">검색 중...</p>;
  }
  if (result.hits.length === 0) {
    return <p className="py-10 text-center text-sm text-neutral-500">&ldquo;{trimmed}&rdquo;에 대한 결과가 없어요</p>;
  }

  const groups = new Map<string, SearchHit[]>();
  for (const hit of result.hits) groups.set(hit.docId, [...(groups.get(hit.docId) ?? []), hit]);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-xs text-neutral-500">
        문서 {groups.size}개에서 {result.hits.length}건{result.hits.length >= 100 ? " (최대 100건까지 표시)" : ""}
      </p>
      {[...groups.values()].map((hits) => (
        <section key={hits[0].docId} className="flex flex-col gap-1.5">
          <Link
            href={`/library/${hits[0].docId}`}
            className="flex items-center gap-2 text-sm font-semibold text-neutral-200 hover:underline"
          >
            <FileIcon className="h-4 w-4 shrink-0 text-indigo-400" />
            <span className="truncate">{hits[0].docName}</span>
          </Link>
          {hits
            .filter((h) => h.kind !== "name")
            .map((hit, i) => (
              <Link
                key={i}
                href={hitHref(hit)}
                className="flex flex-col gap-1 rounded-xl border border-white/[0.06] bg-neutral-900/40 px-3.5 py-2.5 transition-colors hover:border-white/[0.14] hover:bg-neutral-900/80"
              >
                <span className="flex min-w-0 items-center gap-2 text-xs text-neutral-500">
                  <span className="shrink-0 rounded bg-neutral-800 px-1.5 py-0.5 text-neutral-300">{KIND_LABEL[hit.kind]}</span>
                  {hit.page && <span className="shrink-0">p.{hit.page}</span>}
                  {hit.title && <span className="truncate text-neutral-400">{hit.title}</span>}
                </span>
                <span className="text-sm leading-relaxed text-neutral-300">
                  <Highlighted text={hit.snippet} terms={terms} />
                </span>
              </Link>
            ))}
        </section>
      ))}
    </div>
  );
}
