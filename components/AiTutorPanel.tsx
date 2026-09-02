"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { SparkleIcon, SendIcon, CloseIcon, QuoteReplyIcon } from "@/components/icons";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  quote?: string;
  provider?: string;
  durationMs?: number;
}

interface AiTutorPanelProps {
  docId: string;
  quote: string | null;
  onClearQuote: () => void;
}

export default function AiTutorPanel({ docId, quote, onClearQuote }: AiTutorPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  function handleNewChat() {
    setMessages([]);
    setError(null);
    onClearQuote();
  }

  async function handleSend() {
    const text = input.trim();
    if (!text || sending) return;

    const userMessage: ChatMessage = { role: "user", content: text, quote: quote ?? undefined };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    setError(null);
    setSending(true);
    const sentQuote = quote;
    onClearQuote();

    try {
      const res = await fetch(`/api/library/documents/${docId}/tutor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: text,
          quote: sentQuote ?? undefined,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "답변을 받지 못했습니다.");
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: data.answer, provider: data.provider, durationMs: data.durationMs },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-neutral-950">
      <div className="flex-1 overflow-auto p-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-neutral-600">
            <SparkleIcon className="h-6 w-6 text-indigo-400/70" />
            <p className="text-sm">강의 자료에 대해 무엇이든 물어보세요.</p>
            <p className="text-xs">PDF나 설명에서 텍스트를 드래그하면 그 부분에 대해 물어볼 수도 있어요.</p>
          </div>
        )}
        <div className="flex flex-col gap-4">
          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] ${m.role === "user" ? "items-end" : "items-start"} flex flex-col gap-1.5`}>
                {m.quote && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-white/[0.08] bg-neutral-900/70 px-2.5 py-1.5 text-xs text-neutral-400">
                    <QuoteReplyIcon className="mt-0.5 h-3 w-3 shrink-0" />
                    <span className="line-clamp-3">{m.quote}</span>
                  </div>
                )}
                <div
                  className={
                    m.role === "user"
                      ? "rounded-2xl rounded-tr-sm bg-indigo-600 px-3.5 py-2 text-sm text-white"
                      : "rounded-2xl rounded-tl-sm border border-white/[0.07] bg-neutral-900/70 px-3.5 py-2 text-sm text-neutral-200"
                  }
                >
                  {m.role === "assistant" ? <Markdown>{m.content}</Markdown> : m.content}
                </div>
                {m.role === "assistant" && m.provider && (
                  <p className="px-1 text-xs text-neutral-600">
                    {m.provider} · {m.durationMs}ms
                  </p>
                )}
              </div>
            </div>
          ))}
          {sending && (
            <div className="flex justify-start">
              <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-white/[0.07] bg-neutral-900/70 px-3.5 py-2.5">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500 [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500 [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-neutral-500" />
              </div>
            </div>
          )}
          {error && <p className="text-sm text-red-400">{error}</p>}
        </div>
        <div ref={bottomRef} />
      </div>

      <div className="shrink-0 border-t border-white/[0.06] p-3">
        {quote && (
          <div className="mb-2 flex items-start gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] px-3 py-2 text-xs text-neutral-300">
            <QuoteReplyIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-400" />
            <span className="line-clamp-3 flex-1">{quote}</span>
            <button onClick={onClearQuote} className="shrink-0 text-neutral-500 hover:text-neutral-200" aria-label="인용 지우기">
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            rows={1}
            placeholder="AI 튜터에게 무엇이든 물어보세요!"
            className="max-h-32 flex-1 resize-none rounded-xl border border-white/[0.08] bg-neutral-900 px-3 py-2 text-sm text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-indigo-500"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || sending}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition-colors hover:bg-indigo-500 disabled:opacity-30"
            aria-label="보내기"
          >
            <SendIcon className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-2 flex justify-end">
          <button onClick={handleNewChat} className="text-xs text-neutral-500 transition-colors hover:text-neutral-300">
            새 채팅
          </button>
        </div>
      </div>
    </div>
  );
}
