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
import type { DocumentMeta, Folder } from "@/lib/library/types";

// pdfjs-dist (via react-pdf) reads browser-only APIs (DOMMatrix) at import
// time and crashes if evaluated during SSR — same fix as LibraryPdfPane.
const Thumbnail = dynamic(() => import("@/components/Thumbnail"), { ssr: false });

type SortBy = "newest" | "oldest" | "name";

function sortItems<T extends { name: string; createdAt: string }>(items: T[], sortBy: SortBy): T[] {
  const copy = [...items];
  if (sortBy === "name") return copy.sort((a, b) => a.name.localeCompare(b.name, "ko"));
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
      className="group relative flex flex-col items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-4 hover:bg-neutral-900"
    >
      <div className="absolute right-1 top-1 opacity-0 group-hover:opacity-100">
        <ItemMenu
          open={menuOpen}
          onOpenChange={onMenuOpenChange}
          onRename={() => onRenamingChange(true)}
          onMove={onMove}
          onDelete={onDelete}
        />
      </div>
      <button onClick={onOpen} className="text-3xl">
        📁
      </button>
      <NameEditor
        value={folder.name}
        onSave={onSaveName}
        editing={renaming}
        onEditingChange={onRenamingChange}
        className="text-sm text-neutral-200"
      />
    </div>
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
  statusLabel,
}: {
  doc: DocumentMeta;
  menuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  onSaveName: (name: string) => void;
  onMove: () => void;
  onDelete: () => void;
  renaming: boolean;
  onRenamingChange: (v: boolean) => void;
  statusLabel: string;
}) {
  const longPress = useLongPress(() => onMenuOpenChange(true));
  return (
    <div
      {...longPress}
      className="group relative flex flex-col items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-4 hover:bg-neutral-900"
    >
      <div className="absolute right-1 top-1 opacity-0 group-hover:opacity-100">
        <ItemMenu
          open={menuOpen}
          onOpenChange={onMenuOpenChange}
          onRename={() => onRenamingChange(true)}
          onMove={onMove}
          onDelete={onDelete}
        />
      </div>
      <Link href={`/library/${doc.id}`} onClickCapture={longPress.onClickCapture}>
        <Thumbnail docId={doc.id} />
      </Link>
      <NameEditor
        value={doc.name}
        onSave={onSaveName}
        editing={renaming}
        onEditingChange={onRenamingChange}
        className="text-center text-sm text-neutral-200"
      />
      <p className="text-center text-xs text-neutral-600">{statusLabel}</p>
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
  const [sortBy, setSortBy] = useState<SortBy>("newest");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [moveTarget, setMoveTarget] = useState<MoveTarget | null>(null);
  const menu = useOpenMenu();

  // Adjust state during render (not an effect) on folderId change — this
  // codebase's established pattern for prop/URL-driven resets.
  const [lastLoadedFolderId, setLastLoadedFolderId] = useState<string | null | undefined>(undefined);
  if (lastLoadedFolderId !== currentFolderId) {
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

  function statusLabel(doc: DocumentMeta) {
    if (doc.status === "translating") return "번역 중...";
    if (doc.status === "error") return "오류";
    if (doc.status === "extracting") return "처리 중...";
    return `${doc.pageCount}페이지`;
  }

  const folderLabel =
    folderPath.length > 0 ? ["자료실", ...folderPath.map((f) => f.name)].join(" / ") : "자료실 (미지정)";

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="flex items-center justify-between border-b border-neutral-800 px-4 py-3">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold">공부앱</h1>
          <ProviderStatusBadge />
        </div>
        <CreateMenu onCreateFolder={() => setCreatingFolder(true)} onUpload={() => setShowUpload(true)} />
      </header>

      <main className="mx-auto max-w-4xl p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button
              onClick={() => goToBreadcrumb(-1)}
              className={folderPath.length === 0 ? "text-lg font-semibold" : "text-neutral-500 hover:text-neutral-300"}
            >
              자료실
            </button>
            {folderPath.map((folder, i) => (
              <span key={folder.id} className="flex items-center gap-2">
                <span className="text-neutral-600">/</span>
                {i === folderPath.length - 1 ? (
                  <NameEditor
                    value={folder.name}
                    onSave={(name) => handleRenameFolder(folder.id, name)}
                    className="text-lg font-semibold"
                  />
                ) : (
                  <button onClick={() => goToBreadcrumb(i)} className="text-neutral-500 hover:text-neutral-300">
                    {folder.name}
                  </button>
                )}
              </span>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className="rounded border border-neutral-800 bg-neutral-900 px-2 py-1 text-sm text-neutral-300"
          >
            <option value="newest">최신순</option>
            <option value="oldest">오래된순</option>
            <option value="name">이름순</option>
          </select>
        </div>

        <h2 className="mb-3 text-sm font-medium text-neutral-400">폴더</h2>
        <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {creatingFolder && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-4">
              <span className="text-3xl">📁</span>
              <input
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                onBlur={handleCreateFolder}
                onKeyDown={(e) => e.key === "Enter" && handleCreateFolder()}
                placeholder="폴더 이름"
                className="w-full rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-center text-sm"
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
            <p className="col-span-full text-sm text-neutral-600">하위 폴더가 없어요.</p>
          )}
        </div>

        <h2 className="mb-3 text-sm font-medium text-neutral-400">문서</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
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
              statusLabel={statusLabel(doc)}
            />
          ))}
          {documents.length === 0 && <p className="col-span-full text-sm text-neutral-600">문서가 없어요.</p>}
        </div>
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
