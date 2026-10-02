"use client";

import { useEffect, useState } from "react";

interface HealthStatus {
  gemini: { label: string; ok: boolean; detail: string }[];
  openai: { ok: boolean; detail: string };
  ollama: { ok: boolean; detail: string };
}

function Dot({ ok }: { ok: boolean }) {
  return (
    <span
      className={`inline-block h-1.5 w-1.5 rounded-full ${ok ? "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]" : "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.6)]"}`}
    />
  );
}

export default function ProviderStatusBadge() {
  const [status, setStatus] = useState<HealthStatus | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then(setStatus)
      .catch(() => setStatus(null));
  }, []);

  if (!status) {
    return (
      <div className="rounded-full border border-white/[0.07] bg-neutral-900/40 px-3 py-1 text-xs text-neutral-500">
        provider 상태 확인 중...
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-full border border-white/[0.07] bg-neutral-900/40 px-3 py-1 text-xs text-neutral-400">
      <span className="flex items-center gap-1.5">
        <span className="flex items-center gap-1">
          {status.gemini.map((g) => (
            <span key={g.label} title={`${g.label}: ${g.detail}`} className="flex">
              <Dot ok={g.ok} />
            </span>
          ))}
        </span>
        Gemini
      </span>
      <span className="flex items-center gap-1.5" title={status.openai.detail}>
        <Dot ok={status.openai.ok} /> OpenAI
      </span>
      <span className="flex items-center gap-1.5" title={status.ollama.detail}>
        <Dot ok={status.ollama.ok} /> Ollama
      </span>
    </div>
  );
}
