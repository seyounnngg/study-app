"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Markdown from "@/components/Markdown";
import { SparkleIcon, SendIcon, CloseIcon, ImageIcon, PlusIcon, TrashIcon } from "@/components/icons";
import type { TutorAttachment, TutorMessage, TutorThread } from "@/lib/library/types";

interface AiTutorPanelProps {
  docId: string;
  quote: string | null;
  onClearQuote: () => void;
  initialThreads: TutorThread[];
  onThreadsChange: (threads: TutorThread[]) => void;
  currentPage?: number;
  onJumpToPage?: (pageNumber: number) => void;
  // Bumped whenever the tutor tab is brought up (tab click or "AI 튜터에게
  // 묻기"), to put the cursor straight into the question box.
  focusRequest?: number;
}

// A "새 채팅" click (or the first message sent with nothing selected) needs a
// thread to attach to before the server has assigned one — this id marks
// that not-yet-persisted draft locally until the first reply comes back.
const TEMP_PREFIX = "temp:";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function threadLabel(thread: TutorThread): string {
  if (thread.title) return thread.title;
  const firstUser = thread.messages.find((m) => m.role === "user");
  if (firstUser?.content) return firstUser.content.slice(0, 24);
  return "새 채팅";
}

function sortByRecent(threads: TutorThread[]): TutorThread[] {
  return [...threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export default function AiTutorPanel({
  docId,
  quote,
  onClearQuote,
  initialThreads,
  onThreadsChange,
  currentPage,
  onJumpToPage,
  focusRequest = 0,
}: AiTutorPanelProps) {
  const [threads, setThreads] = useState<TutorThread[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => sortByRecent(initialThreads)[0]?.id ?? null);
  // Showing the thread list and showing a conversation are mutually
  // exclusive screens — once a chat is open, its history is the only thing
  // on screen until the user explicitly goes back.
  const [view, setView] = useState<"list" | "chat">(() => (sortByRecent(initialThreads)[0] ? "chat" : "list"));
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [input, setInput] = useState("");
  const [attachment, setAttachment] = useState<TutorAttachment | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  // Tracks whether the user was already at the bottom right before this
  // update — only auto-scroll in that case, so reading up through earlier
  // history doesn't get yanked back down when a new answer lands. Starts
  // true so the panel still opens scrolled to the latest message.
  const shouldAutoScrollRef = useRef(true);

  const sortedThreads = useMemo(() => sortByRecent(threads), [threads]);
  const activeThread = threads.find((t) => t.id === activeThreadId) ?? null;
  const messages = useMemo(() => activeThread?.messages ?? [], [activeThread]);

  function handleScroll() {
    const el = scrollContainerRef.current;
    if (!el) return;
    shouldAutoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  // Opening a thread should always land on its latest message instantly,
  // like any normal chat app — whether that's switching to a different
  // thread, or coming back from the list view to the *same* one (reselecting
  // an already-active thread doesn't change activeThreadId, so `view` has to
  // be a dependency too, or re-entering it wouldn't re-trigger this).
  // useLayoutEffect (not useEffect) so this runs before the browser paints —
  // no flash of the top of the conversation — and, since React always runs
  // every layout effect before any passive effect in the same commit, before
  // the "smooth-follow a new message" effect below regardless of declaration
  // order.
  useLayoutEffect(() => {
    if (view !== "chat") return;
    shouldAutoScrollRef.current = true;
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [activeThreadId, view]);

  // A new message arriving while the thread is already open: only follow it
  // down if the user was already at the bottom, so reading back through
  // history doesn't get yanked away — and animate, since this is a live
  // update, not "opening a conversation".
  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, sending]);

  // A quote sent in from selecting text in the document should always drop
  // the user straight into composing a question, even if they were sitting
  // on the chat list. Adjusting state during render (comparing against the
  // last-seen quote) instead of an effect avoids an extra render pass.
  const [lastQuote, setLastQuote] = useState(quote);
  if (quote !== lastQuote) {
    setLastQuote(quote);
    if (quote) setView("chat");
  }

  // Focus happens in an effect, i.e. after the render that shows the tab /
  // chat view has been committed — a hidden (visibility: hidden) box can't
  // take focus. preventScroll keeps the message list where the
  // scroll-to-latest logic put it.
  const [focusTick, setFocusTick] = useState(0);
  const focusInput = () => setFocusTick((n) => n + 1);
  useEffect(() => {
    if (focusRequest > 0 || focusTick > 0) inputRef.current?.focus({ preventScroll: true });
  }, [focusRequest, focusTick]);

  function handleSelectThread(id: string) {
    if (id !== activeThreadId) {
      setError(null);
      setAttachment(null);
      onClearQuote();
    }
    setActiveThreadId(id);
    setView("chat");
    focusInput();
  }

  function handleDeleteThread(id: string) {
    if (!confirm("이 채팅방을 삭제할까요? 대화 내용이 모두 사라져요.")) return;
    const next = threads.filter((t) => t.id !== id);
    setThreads(next);
    // Calling onThreadsChange (which updates DocumentViewer's own state)
    // from inside a setThreads updater would update another component while
    // this one is rendering — do it here instead, as a plain side effect.
    if (!id.startsWith(TEMP_PREFIX)) onThreadsChange(next);
    if (id === activeThreadId) setActiveThreadId(null);
    if (!id.startsWith(TEMP_PREFIX)) {
      fetch(`/api/library/documents/${docId}/tutor/threads/${id}`, { method: "DELETE" }).catch(() => {});
    }
  }

  function handleNewChat() {
    setError(null);
    setAttachment(null);
    onClearQuote();
    const existingDraft = threads.find((t) => t.id.startsWith(TEMP_PREFIX) && t.messages.length === 0);
    if (existingDraft) {
      setActiveThreadId(existingDraft.id);
      setView("chat");
      focusInput();
      return;
    }
    const now = new Date().toISOString();
    const draft: TutorThread = { id: `${TEMP_PREFIX}${crypto.randomUUID()}`, title: null, createdAt: now, updatedAt: now, messages: [] };
    setThreads((prev) => [draft, ...prev]);
    setActiveThreadId(draft.id);
    setView("chat");
    focusInput();
  }

  function startRenameThread() {
    if (!activeThread) return;
    setTitleDraft(threadLabel(activeThread));
    setEditingTitle(true);
  }

  function saveRenameThread() {
    setEditingTitle(false);
    if (!activeThread) return;
    const title = titleDraft.trim();
    if (!title || title === activeThread.title) return;
    const targetId = activeThread.id;
    const idx = threads.findIndex((t) => t.id === targetId);
    if (idx === -1) return;
    const updated = threads.map((t, i) => (i === idx ? { ...t, title } : t));
    setThreads(updated);
    if (!targetId.startsWith(TEMP_PREFIX)) onThreadsChange(updated);
    if (!targetId.startsWith(TEMP_PREFIX)) {
      fetch(`/api/library/documents/${docId}/tutor/threads/${targetId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      }).catch(() => {});
    }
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

    const priorMessages = activeThread?.messages ?? [];
    const isPersisted = !!activeThreadId && !activeThreadId.startsWith(TEMP_PREFIX);
    const draftId = activeThreadId ?? `${TEMP_PREFIX}${crypto.randomUUID()}`;
    const draftTitle = activeThread?.title ?? null;

    const userMessage: TutorMessage = {
      role: "user",
      content: text,
      quote: quote ?? undefined,
      image: attachment ?? undefined,
    };
    const nextMessages = [...priorMessages, userMessage];

    setThreads((prev) => {
      const idx = prev.findIndex((t) => t.id === draftId);
      const now = new Date().toISOString();
      if (idx === -1) {
        return [{ id: draftId, title: draftTitle, createdAt: now, updatedAt: now, messages: nextMessages }, ...prev];
      }
      return prev.map((t, i) => (i === idx ? { ...t, messages: nextMessages, updatedAt: now } : t));
    });
    setActiveThreadId(draftId);
    setView("chat");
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
          threadId: isPersisted ? draftId : undefined,
          title: isPersisted ? undefined : draftTitle ?? undefined,
          question: text || "이미지를 보고 설명해줘",
          quote: sentQuote ?? undefined,
          currentPage,
          history: priorMessages.map((m) => ({ role: m.role, content: m.content })),
          image: sentAttachment
            ? { mimeType: sentAttachment.mimeType, data: (sentAttachment.dataUrl ?? "").split(",")[1] }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "답변을 받지 못했습니다.");

      const assistantMessage: TutorMessage = {
        role: "assistant",
        content: data.answer,
        provider: data.provider,
        durationMs: data.durationMs,
      };
      const realThreadId: string = data.threadId ?? draftId;

      // Computed against `prev` (the updater form) rather than the `threads`
      // closure, since another send or a thread switch could have changed
      // state while this request was in flight. The updater itself runs
      // synchronously, so `notifyList` is populated before setThreads
      // returns — letting onThreadsChange be called as a plain statement
      // afterward instead of from inside the updater, which would otherwise
      // update DocumentViewer's state while this component is rendering.
      let notifyList: TutorThread[] | null = null;
      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === draftId);
        const finalMessages = [...nextMessages, assistantMessage];
        const finalThread: TutorThread = {
          id: realThreadId,
          title: idx !== -1 ? prev[idx].title : draftTitle,
          createdAt: idx !== -1 ? prev[idx].createdAt : new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          messages: finalMessages,
        };
        const updatedList = idx === -1 ? [finalThread, ...prev] : prev.map((t, i) => (i === idx ? finalThread : t));
        notifyList = updatedList;
        return updatedList;
      });
      if (notifyList) onThreadsChange(notifyList);
      setActiveThreadId(realThreadId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      // Roll the optimistic user message back off so a failed send doesn't
      // look like it went through; drop the draft entirely if it was a
      // brand-new chat that never actually got a message in.
      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === draftId);
        if (idx === -1) return prev;
        if (priorMessages.length === 0) return prev.filter((t) => t.id !== draftId);
        return prev.map((t, i) => (i === idx ? { ...t, messages: priorMessages } : t));
      });
    } finally {
      setSending(false);
    }
  }

  if (view === "list") {
    return (
      <div className="flex h-full flex-col bg-neutral-950">
        <div className="shrink-0 p-3">
          <button
            onClick={handleNewChat}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] px-3 py-2 text-sm font-medium text-neutral-300 transition-colors hover:bg-white/[0.06]"
          >
            <PlusIcon className="h-4 w-4" />새 채팅
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          {sortedThreads.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-neutral-600">아직 채팅방이 없어요.</p>
          ) : (
            sortedThreads.map((t) => (
              <div key={t.id} className="mb-1 flex items-center rounded-lg hover:bg-white/[0.06]">
                <button
                  onClick={() => handleSelectThread(t.id)}
                  className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm text-neutral-300"
                >
                  {threadLabel(t)}
                </button>
                <button
                  onClick={() => handleDeleteThread(t.id)}
                  className="mr-1 shrink-0 rounded p-1.5 text-neutral-600 transition-colors hover:text-red-400"
                  aria-label="채팅방 삭제"
                  title="채팅방 삭제"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-neutral-950">
      <div className="flex shrink-0 items-center gap-2 border-b border-white/[0.06] px-3 py-2">
        <button
          onClick={() => setView("list")}
          className="shrink-0 text-neutral-500 transition-colors hover:text-neutral-200"
          aria-label="채팅 목록으로"
          title="채팅 목록으로"
        >
          ←
        </button>
        {editingTitle ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={saveRenameThread}
            onKeyDown={(e) => e.key === "Enter" && saveRenameThread()}
            className="min-w-0 flex-1 rounded border border-white/10 bg-neutral-900 px-2 py-1 text-sm text-neutral-100 outline-none"
          />
        ) : (
          <button
            onClick={startRenameThread}
            disabled={!activeThread}
            className="min-w-0 flex-1 truncate text-left text-sm font-medium text-neutral-200 hover:underline disabled:no-underline"
            title="채팅방 이름 바꾸기"
          >
            {activeThread ? threadLabel(activeThread) : "새 채팅"}
          </button>
        )}
      </div>

      <div ref={scrollContainerRef} onScroll={handleScroll} data-scroll-anchor className="flex-1 overflow-auto p-4">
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
              {/* min-w-0: this is a flex item of the row above, whose default
                  min-width is its content's min-content size — a wide table
                  in the answer would otherwise win over max-w-[85%] and push
                  the whole message list into horizontal scroll instead of
                  just the table itself. */}
              <div
                className={`min-w-0 max-w-[85%] ${m.role === "user" ? "items-end" : "items-start"} flex flex-col gap-1.5`}
              >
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
                  <img src={m.image.url ?? m.image.dataUrl} alt="첨부 이미지" className="max-h-40 rounded-lg border border-white/[0.08]" />
                )}
                {m.content && (
                  // max-w-full: as a flex item of the column above with
                  // align-items: start/end (not stretch), this sizes itself
                  // to fit its content — a wide table would otherwise make
                  // it visually spill past the bubble wrapper's max-w-[85%]
                  // instead of respecting it, leaving the table's own
                  // overflow-x-auto (in Markdown) nothing to actually scroll
                  // within.
                  <div
                    className={
                      m.role === "user"
                        ? "max-w-full min-w-0 rounded-2xl rounded-tr-sm bg-neutral-800 px-3.5 py-2 text-sm whitespace-pre-wrap break-words text-neutral-100"
                        : "max-w-full min-w-0 rounded-2xl rounded-tl-sm border border-white/[0.07] bg-neutral-900/70 px-3.5 py-2 text-sm text-neutral-200"
                    }
                  >
                    {m.role === "assistant" ? <Markdown onPageClick={onJumpToPage}>{m.content}</Markdown> : m.content}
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
            ref={inputRef}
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
      </div>
    </div>
  );
}
