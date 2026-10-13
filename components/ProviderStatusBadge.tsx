"use client";

import { useEffect, useState } from "react";

interface HealthStatus {
  gemini: { label: string; ok: boolean; state: "ok" | "exhausted" | "failing" | "error"; detail: string }[];
  openai: { ok: boolean; detail: string };
  ollama: { ok: boolean; detail: string };
}

const DOT_COLORS = {
  ok: "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]",
  exhausted: "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.7)]",
  // Key is fine but recent real requests failed (503, 400, network).
  failing: "bg-orange-500 shadow-[0_0_6px_rgba(249,115,22,0.7)]",
  error: "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.6)]",
};

function Dot({ ok, state }: { ok: boolean; state?: keyof typeof DOT_COLORS }) {
  return <span className={`inline-block h-1.5 w-1.5 rounded-full ${DOT_COLORS[state ?? (ok ? "ok" : "error")]}`} />;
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
          {status.gemini.map((g, i) => (
            <span key={g.label} title={`${i + 1}. ${g.label}: ${g.detail}`} className="flex">
              <Dot ok={g.ok} state={g.state} />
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
