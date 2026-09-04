"use client";

import { useEffect, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { SparkleIcon, SendIcon, CloseIcon, ImageIcon } from "@/components/icons";
import type { TutorAttachment, TutorMessage } from "@/lib/library/types";

interface AiTutorPanelProps {
  docId: string;
  quote: string | null;
  onClearQuote: () => void;
  initialMessages: TutorMessage[];
  onMessagesChange: (messages: TutorMessage[]) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export default function AiTutorPanel({ docId, quote, onClearQuote, initialMessages, onMessagesChange }: AiTutorPanelProps) {
  const [messages, setMessages] = useState<TutorMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState<TutorAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  // Tracks whether the user was already at the bottom right before this
  // update — only auto-scroll in that case, so reading up through earlier
  // history doesn't get yanked back down when a new answer lands. Starts
  // true so the panel still opens scrolled to the latest message.
  const shouldAutoScrollRef = useRef(true);

  function handleScroll() {
    const el = scrollContainerRef.current;
    if (!el) return;
    shouldAutoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending]);

  function handleNewChat() {
    setMessages([]);
    setError(null);
    setAttachment(null);
    onClearQuote();
    onMessagesChange([]);
    fetch(`/api/library/documents/${docId}/tutor/reset`, { method: "POST" }).catch(() => {});
  }

  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    setAttachment({ mimeType: file.type, dataUrl });
  }

  async function handleSend(overrideText?: string) {
    const text = (overrideText ?? input).trim();
    if ((!text && !attachment) || sending) return;

    const userMessage: TutorMessage = {
      role: "user",
      content: text,
      quote: quote ?? undefined,
      image: attachment ?? undefined,
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setInput("");
    // Enter-to-commit on a Korean (or other IME) composition can fire its
    // own native input/compositionend event slightly *after* this handler
    // runs, re-populating the field with just the last character — clearing
    // again next frame catches that straggler without affecting normal typing.
    requestAnimationFrame(() => setInput(""));
    setError(null);
    setSending(true);
    const sentQuote = quote;
    const sentAttachment = attachment;
    onClearQuote();
    setAttachment(null);

    try {
      const res = await fetch(`/api/library/documents/${docId}/tutor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: text || "이미지를 보고 설명해줘",
          quote: sentQuote ?? undefined,
          history: messages.map((m) => ({ role: m.role, content: m.content })),
          image: sentAttachment
            ? { mimeType: sentAttachment.mimeType, data: sentAttachment.dataUrl.split(",")[1] }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "답변을 받지 못했습니다.");
      const withAnswer: TutorMessage[] = [
        ...nextMessages,
        { role: "assistant", content: data.answer, provider: data.provider, durationMs: data.durationMs },
      ];
      setMessages(withAnswer);
      onMessagesChange(withAnswer);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-neutral-950">
      <div ref={scrollContainerRef} onScroll={handleScroll} className="flex-1 overflow-auto p-4">
        {messages.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-neutral-600">
            <SparkleIcon className="h-6 w-6 text-neutral-500" />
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
                    <span aria-hidden className="shrink-0 leading-4">
                      ↳
                    </span>
                    <span className="line-clamp-3">{m.quote}</span>
                  </div>
                )}
                {m.image && (
                  // eslint-disable-next-line @next/next/no-img-element -- ephemeral chat attachment, not a static asset
                  <img src={m.image.dataUrl} alt="첨부 이미지" className="max-h-40 rounded-lg border border-white/[0.08]" />
                )}
                {m.content && (
                  <div
                    className={
                      m.role === "user"
                        ? "rounded-2xl rounded-tr-sm bg-neutral-800 px-3.5 py-2 text-sm text-neutral-100"
                        : "rounded-2xl rounded-tl-sm border border-white/[0.07] bg-neutral-900/70 px-3.5 py-2 text-sm text-neutral-200"
                    }
                  >
                    {m.role === "assistant" ? <Markdown>{m.content}</Markdown> : m.content}
                  </div>
                )}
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
          <div className="mb-2 flex items-start gap-2 rounded-xl border border-white/[0.08] bg-neutral-900/70 px-3 py-2 text-xs text-neutral-300">
            <span aria-hidden className="shrink-0 text-neutral-500 leading-4">
              ↳
            </span>
            <span className="line-clamp-3 flex-1">{quote}</span>
            <button onClick={onClearQuote} className="shrink-0 text-neutral-500 hover:text-neutral-200" aria-label="인용 지우기">
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        {attachment && (
          <div className="mb-2 flex items-center gap-2 rounded-xl border border-white/[0.08] bg-neutral-900/70 px-2 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- ephemeral local preview, not a static asset */}
            <img src={attachment.dataUrl} alt="첨부 미리보기" className="h-10 w-10 rounded-lg object-cover" />
            <span className="flex-1 text-xs text-neutral-400">이미지 첨부됨</span>
            <button
              onClick={() => setAttachment(null)}
              className="shrink-0 text-neutral-500 hover:text-neutral-200"
              aria-label="첨부 지우기"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePickImage} className="hidden" />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-white/[0.06] hover:text-neutral-200"
            aria-label="이미지 첨부"
            title="이미지 첨부"
          >
            <ImageIcon className="h-4.5 w-4.5" />
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              // For IME input (Korean etc.), the Enter that commits the
              // composition's last character updates the textarea's DOM
              // value synchronously before this handler runs, but React's
              // `input` state (from the composition's own onChange) can
              // still be one render behind. Read the live DOM value instead
              // of `input` so that trailing character is never dropped from
              // the sent text or left stranded in the box afterward.
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend(e.currentTarget.value);
              }
            }}
            rows={1}
            placeholder="AI 튜터에게 무엇이든 물어보세요!"
            className="max-h-32 flex-1 resize-none rounded-xl border border-white/[0.08] bg-neutral-900 px-3 py-2 text-sm text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-white/20"
          />
          <button
            onClick={() => handleSend()}
            disabled={(!input.trim() && !attachment) || sending}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-neutral-900 transition-colors hover:bg-neutral-200 disabled:opacity-30"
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
