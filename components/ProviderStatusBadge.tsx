"use client";

import { useEffect, useState } from "react";

interface HealthStatus {
  gemini: { ok: boolean; detail: string };
  openai: { ok: boolean; detail: string };
  ollama: { ok: boolean; detail: string };
}

function Dot({ ok }: { ok: boolean }) {
  return <span className={`inline-block h-2 w-2 rounded-full ${ok ? "bg-green-500" : "bg-red-500"}`} />;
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
    return <div className="text-sm text-neutral-500">provider 상태 확인 중...</div>;
  }

  return (
    <div className="flex gap-4 text-sm text-neutral-300">
      <span className="flex items-center gap-1.5" title={status.gemini.detail}>
        <Dot ok={status.gemini.ok} /> Gemini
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
