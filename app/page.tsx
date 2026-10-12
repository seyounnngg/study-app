"use client";

import { Suspense, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";
import Link from "next/link";
import ProviderStatusBadge from "@/components/ProviderStatusBadge";
import CreateMenu from "@/components/CreateMenu";
import UploadDialog from "@/components/UploadForm";
import NameEditor from "@/components/NameEditor";
import ItemMenu, { useOpenMenu } from "@/components/ItemMenu";
import FolderPicker from "@/components/FolderPicker";
import LibrarySearchResults from "@/components/LibrarySearchResults";
import { FolderIcon, FileIcon, SortIcon, ChevronDownIcon, ChevronRightIcon, SearchIcon, CloseIcon } from "@/components/icons";
import type { DocumentMeta, Folder } from "@/lib/library/types";

// pdfjs-dist (via react-pdf) reads browser-only APIs (DOMMatrix) at import
// time and crashes if evaluated during SSR — same fix as LibraryPdfPane.
const Thumbnail = dynamic(() => import("@/components/Thumbnail"), { ssr: false });

type SortBy = "newest" | "oldest" | "name";

function sortItems<T extends { name: string; createdAt: string }>(items: T[], sortBy: SortBy): T[] {
  const copy = [...items];
  // numeric: "Chapter 2" sorts before "Chapter 10", like Finder does.
  if (sortBy === "name") return copy.sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));
  if (sortBy === "oldest") return copy.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// Fires onLongPress after a hold; guards the following click so a long
// press doesn't also trigger the card's normal tap-to-open navigation.
function useLongPress(onLongPress: () => void, delay = 500) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firedRef = useRef(false);

  function start() {
    firedRef.current = false;
    timerRef.current = setTimeout(() => {
      firedRef.current = true;
      onLongPress();
    }, delay);
  }
  function clear() {
    if (timerRef.current) clearTimeout(timerRef.current);
  }
  function guardClick(e: { preventDefault: () => void; stopPropagation: () => void }) {
    if (firedRef.current) {
      e.preventDefault();
      e.stopPropagation();
      firedRef.current = false;
    }
  }

  return { onPointerDown: start, onPointerUp: clear, onPointerLeave: clear, onClickCapture: guardClick };
}

type MoveTarget = { type: "folder" | "document"; id: string; name: string };

function FolderCard({
  folder,
  menuOpen,
  onMenuOpenChange,
  onOpen,
  onSaveName,
  onMove,
  onDelete,
  renaming,
  onRenamingChange,
}: {
  folder: Folder;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  onOpen: () => void;
  onSaveName: (name: string) => void;
  onMove: () => void;
  onDelete: () => void;
  renaming: boolean;
  onRenamingChange: (v: boolean) => void;
}) {
  const longPress = useLongPress(() => onMenuOpenChange(true));
  return (
    <div
      {...longPress}
      className="group relative flex flex-col gap-2.5 rounded-2xl border border-white/[0.07] bg-neutral-900/40 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-all hover:-translate-y-0.5 hover:border-white/[0.14] hover:bg-neutral-900 hover:shadow-lg hover:shadow-black/30"
    >
      <div className="absolute right-2 top-2 z-10 opacity-70 transition-opacity group-hover:opacity-100">
        <ItemMenu
          open={menuOpen}
          onOpenChange={onMenuOpenChange}
          onRename={() => onRenamingChange(true)}
          onMove={onMove}
          onDelete={onDelete}
        />
      </div>
      <button
        onClick={onOpen}
        className="flex aspect-video w-full items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/[0.14] to-amber-500/[0.03] transition-colors group-hover:from-amber-500/20 group-hover:to-amber-500/5"
      >
        <FolderIcon className="h-9 w-9 text-amber-400/90" />
      </button>
      <NameEditor
        value={folder.name}
        onSave={onSaveName}
        editing={renaming}
        onEditingChange={onRenamingChange}
        className="truncate text-sm font-medium text-neutral-200"
      />
    </div>
  );
}

const STATUS_STYLE: Record<DocumentMeta["status"], { text: (doc: DocumentMeta) => string; className: string; pulse?: boolean }> = {
  extracting: { text: () => "처리 중...", className: "bg-neutral-800 text-neutral-400", pulse: true },
  translating: { text: () => "번역 중...", className: "bg-amber-500/10 text-amber-400", pulse: true },
  error: { text: () => "오류", className: "bg-red-500/10 text-red-400" },
  ready: { text: (doc) => `${doc.pageCount}페이지`, className: "bg-neutral-800/80 text-neutral-500" },
};

function StatusPill({ doc }: { doc: DocumentMeta }) {
  const { text, className, pulse } = STATUS_STYLE[doc.status];
  return (
    <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${className}`}>
      {pulse && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}
      {text(doc)}
    </span>
  );
}

function DocumentCard({
  doc,
  menuOpen,
  onMenuOpenChange,
  onSaveName,
  onMove,
  onDelete,
  renaming,
  onRenamingChange,
}: {
  doc: DocumentMeta;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  onSaveName: (name: string) => void;
  onMove: () => void;
  onDelete: () => void;
  renaming: boolean;
  onRenamingChange: (v: boolean) => void;
}) {
  const longPress = useLongPress(() => onMenuOpenChange(true));
  return (
    <div
      {...longPress}
      className="group relative flex flex-col gap-2.5 rounded-2xl border border-white/[0.07] bg-neutral-900/40 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-all hover:-translate-y-0.5 hover:border-white/[0.14] hover:bg-neutral-900 hover:shadow-lg hover:shadow-black/30"
    >
      <div className="absolute right-2 top-2 z-10 opacity-70 transition-opacity group-hover:opacity-100">
        <ItemMenu
          open={menuOpen}
          onOpenChange={onMenuOpenChange}
          onRename={() => onRenamingChange(true)}
          onMove={onMove}
          onDelete={onDelete}
        />
      </div>
      <Link
        href={`/library/${doc.id}`}
        onClickCapture={longPress.onClickCapture}
        className="block overflow-hidden rounded-xl"
      >
        <Thumbnail docId={doc.id} />
      </Link>
      <div className="flex flex-col gap-1.5">
        <NameEditor
          value={doc.name}
          onSave={onSaveName}
          editing={renaming}
          onEditingChange={onRenamingChange}
          className="truncate text-sm font-medium text-neutral-200"
        />
        <StatusPill doc={doc} />
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={null}>
      <HomeContent />
    </Suspense>
  );
}

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentFolderId = searchParams.get("folderId");

  const [folderPath, setFolderPath] = useState<Folder[]>([]);
  const [subfolders, setSubfolders] = useState<Folder[]>([]);
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderSubmitting, setFolderSubmitting] = useState(false);
  const [sortBy, setSortBy] = useState<SortBy>("name");
  const [searchQuery, setSearchQuery] = useState("");
  const searching = searchQuery.trim().length >= 2;
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<MoveTarget | null>(null);
  const menu = useOpenMenu();

  // Adjust state during render (not an effect) on folderId change — this
  // codebase's established pattern for prop/URL-driven resets.
  // Browser only: this also runs once during server rendering, where a
  // relative fetch URL throws (an unhandled rejection in the server logs).
  const [lastLoadedFolderId, setLastLoadedFolderId] = useState<string | null | undefined>(undefined);
  if (typeof window !== "undefined" && lastLoadedFolderId !== currentFolderId) {
    setLastLoadedFolderId(currentFolderId);
    const folderQuery = currentFolderId === null ? "" : `?parentId=${currentFolderId}`;
    fetch(`/api/library/folders${folderQuery}`)
      .then((res) => res.json())
      .then((data) => setSubfolders(data.folders));

    const docQuery = currentFolderId === null ? "unfiled" : currentFolderId;
    fetch(`/api/library/documents?folderId=${docQuery}`)
      .then((res) => res.json())
      .then((data) => setDocuments(data.documents));

    if (currentFolderId === null) {
      setFolderPath([]);
    } else {
      fetch(`/api/library/folders/${currentFolderId}/path`)
        .then((res) => res.json())
        .then((data) => setFolderPath(data.path));
    }
  }

  async function handleCreateFolder() {
    if (folderSubmitting) return;
    if (!newFolderName.trim()) {
      setCreatingFolder(false);
      return;
    }
    setFolderSubmitting(true);
    try {
      const res = await fetch("/api/library/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newFolderName.trim(), parentId: currentFolderId }),
      });
      const data = await res.json();
      setSubfolders((prev) => [...prev, data.folder]);
    } finally {
      setNewFolderName("");
      setCreatingFolder(false);
      setFolderSubmitting(false);
    }
  }

  async function handleRenameFolder(id: string, name: string) {
    setSubfolders((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)));
    setFolderPath((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)));
    await fetch(`/api/library/folders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
  }

  async function handleRenameDocument(id: string, name: string) {
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, name } : d)));
    await fetch(`/api/library/documents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
  }

  async function handleDeleteFolder(id: string, name: string) {
    if (!confirm(`"${name}" 폴더를 삭제할까요? (안에 문서나 하위 폴더가 있으면 삭제되지 않아요)`)) return;
    const res = await fetch(`/api/library/folders/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      alert(data?.error ?? "폴더 삭제에 실패했습니다.");
      return;
    }
    setSubfolders((prev) => prev.filter((f) => f.id !== id));
  }

  async function handleDeleteDocument(id: string, name: string) {
    if (!confirm(`"${name}" 문서를 삭제할까요? 되돌릴 수 없어요.`)) return;
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    await fetch(`/api/library/documents/${id}`, { method: "DELETE" });
  }

  async function handleMoveSelect(folderId: string | null) {
    if (!moveTarget) return;
    if (moveTarget.type === "folder") {
      await fetch(`/api/library/folders/${moveTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parentId: folderId }),
      });
      setSubfolders((prev) => prev.filter((f) => f.id !== moveTarget.id));
    } else {
      await fetch(`/api/library/documents/${moveTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      });
      setDocuments((prev) => prev.filter((d) => d.id !== moveTarget.id));
    }
    setMoveTarget(null);
  }

  function openFolder(folder: Folder) {
    router.push(`/?folderId=${folder.id}`);
  }

  function goToBreadcrumb(index: number) {
    // index -1 means the root ("자료실")
    if (index === -1) {
      router.push("/");
    } else {
      router.push(`/?folderId=${folderPath[index].id}`);
    }
  }

  const folderLabel =
    folderPath.length > 0 ? ["자료실", ...folderPath.map((f) => f.name)].join(" / ") : "자료실 (미지정)";

  return (
    <div className="min-h-screen text-neutral-100">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-white/[0.06] bg-neutral-950/70 px-5 py-3.5 backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <h1 className="text-[15px] font-semibold tracking-tight text-neutral-100">노트덱</h1>
          <div className="hidden h-4 w-px bg-white/10 sm:block" />
          <div className="hidden sm:block">
            <ProviderStatusBadge />
          </div>
        </div>
        <div className="relative ml-3 w-full max-w-64">
          <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setSearchQuery("")}
            placeholder="모든 자료에서 검색"
            className="w-full rounded-lg border border-white/[0.08] bg-neutral-900/70 py-1.5 pl-8 pr-7 text-sm text-neutral-200 outline-none transition-colors placeholder:text-neutral-600 hover:border-white/[0.16] focus:border-indigo-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              aria-label="검색 지우기"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-neutral-500 hover:text-neutral-300"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-8">
        {searching ? (
          <LibrarySearchResults query={searchQuery} />
        ) : (
          <>
            <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  onClick={() => goToBreadcrumb(-1)}
                  className={
                    folderPath.length === 0
                      ? "text-xl font-semibold tracking-tight"
                      : "rounded-md px-1.5 py-0.5 text-sm text-neutral-500 transition-colors hover:bg-neutral-900 hover:text-neutral-200"
                  }
                >
                  자료실
                </button>
                {folderPath.map((folder, i) => (
                  <span key={folder.id} className="flex items-center gap-1.5">
                    <ChevronRightIcon className="h-3.5 w-3.5 text-neutral-700" />
                    {i === folderPath.length - 1 ? (
                      <NameEditor
                        value={folder.name}
                        onSave={(name) => handleRenameFolder(folder.id, name)}
                        className="text-xl font-semibold tracking-tight"
                      />
                    ) : (
                      <button
                        onClick={() => goToBreadcrumb(i)}
                        className="rounded-md px-1.5 py-0.5 text-sm text-neutral-500 transition-colors hover:bg-neutral-900 hover:text-neutral-200"
                      >
                        {folder.name}
                      </button>
                    )}
                  </span>
                ))}
              </div>

              <div className="relative flex items-center gap-1.5 text-neutral-500">
                <SortIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortBy)}
                  className="appearance-none rounded-lg border border-white/[0.08] bg-neutral-900/70 py-1.5 pl-8 pr-7 text-sm text-neutral-300 outline-none transition-colors hover:border-white/[0.16] focus:border-indigo-500"
                >
                  <option value="name">이름순</option>
                  <option value="newest">최신순</option>
                  <option value="oldest">오래된순</option>
                </select>
                <ChevronDownIcon className="pointer-events-none absolute right-2 h-3.5 w-3.5" />
              </div>
            </div>

            <div className="mb-3 flex items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">폴더</h2>
              {subfolders.length > 0 && <span className="text-xs text-neutral-700">{subfolders.length}</span>}
            </div>
            <div className="mb-10 grid grid-cols-[repeat(auto-fill,12rem)] gap-4">
              <CreateMenu onCreateFolder={() => setCreatingFolder(true)} onUpload={() => setShowUpload(true)} />
              {creatingFolder && (
                <div className="flex flex-col gap-2.5 rounded-2xl border border-white/[0.07] bg-neutral-900/40 p-3">
                  <div className="flex aspect-video w-full items-center justify-center rounded-xl bg-gradient-to-br from-amber-500/[0.14] to-amber-500/[0.03]">
                    <FolderIcon className="h-9 w-9 text-amber-400/90" />
                  </div>
                  <input
                    autoFocus
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onBlur={handleCreateFolder}
                    onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
                    placeholder="폴더 이름"
                    className="w-full rounded-lg border border-white/[0.12] bg-neutral-950 px-2 py-1.5 text-center text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              )}
              {sortItems(subfolders, sortBy).map((folder) => (
                <FolderCard
                  key={folder.id}
                  folder={folder}
                  menuOpen={menu.isOpen(folder.id)}
                  onMenuOpenChange={(open) => menu.toggle(folder.id, open)}
                  onOpen={() => openFolder(folder)}
                  onSaveName={(name) => handleRenameFolder(folder.id, name)}
                  onMove={() => setMoveTarget({ type: "folder", id: folder.id, name: folder.name })}
                  onDelete={() => handleDeleteFolder(folder.id, folder.name)}
                  renaming={renamingId === folder.id}
                  onRenamingChange={(v) => setRenamingId(v ? folder.id : null)}
                />
              ))}
              {subfolders.length === 0 && !creatingFolder && (
                <div className="col-span-full flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/[0.08] py-8 text-neutral-600">
                  <FolderIcon className="h-6 w-6 opacity-50" />
                  <p className="text-sm">하위 폴더가 없어요</p>
                </div>
              )}
            </div>

            <div className="mb-3 flex items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">문서</h2>
              {documents.length > 0 && <span className="text-xs text-neutral-700">{documents.length}</span>}
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,12rem)] gap-4">
              {sortItems(documents, sortBy).map((doc) => (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  menuOpen={menu.isOpen(doc.id)}
                  onMenuOpenChange={(open) => menu.toggle(doc.id, open)}
                  onSaveName={(name) => handleRenameDocument(doc.id, name)}
                  onMove={() => setMoveTarget({ type: "document", id: doc.id, name: doc.name })}
                  onDelete={() => handleDeleteDocument(doc.id, doc.name)}
                  renaming={renamingId === doc.id}
                  onRenamingChange={(v) => setRenamingId(v ? doc.id : null)}
                />
              ))}
              {documents.length === 0 && (
                <div className="col-span-full flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/[0.08] py-8 text-neutral-600">
                  <FileIcon className="h-6 w-6 opacity-50" />
                  <p className="text-sm">문서가 없어요</p>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {showUpload && (
        <UploadDialog folderId={currentFolderId} folderLabel={folderLabel} onClose={() => setShowUpload(false)} />
      )}

      {moveTarget && (
        <FolderPicker
          title={`"${moveTarget.name}" 이동`}
          excludeSubtreeOf={moveTarget.type === "folder" ? moveTarget.id : undefined}
          onSelect={handleMoveSelect}
          onClose={() => setMoveTarget(null)}
        />
      )}
    </div>
  );
}
