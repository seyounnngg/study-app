"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ProviderStatusBadge from "@/components/ProviderStatusBadge";
import CreateMenu from "@/components/CreateMenu";
import UploadDialog from "@/components/UploadForm";
import NameEditor from "@/components/NameEditor";
import type { DocumentMeta, Folder } from "@/lib/library/types";

export default function Home() {
  const [folderPath, setFolderPath] = useState<Folder[]>([]);
  const [subfolders, setSubfolders] = useState<Folder[]>([]);
  const [documents, setDocuments] = useState<DocumentMeta[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [folderSubmitting, setFolderSubmitting] = useState(false);

  const currentFolder = folderPath.length > 0 ? folderPath[folderPath.length - 1] : null;
  const currentFolderId = currentFolder?.id ?? null;

  useEffect(() => {
    const query = currentFolderId === null ? "" : `?parentId=${currentFolderId}`;
    fetch(`/api/library/folders${query}`)
      .then((res) => res.json())
      .then((data) => setSubfolders(data.folders));
  }, [currentFolderId]);

  useEffect(() => {
    const query = currentFolderId === null ? "unfiled" : currentFolderId;
    fetch(`/api/library/documents?folderId=${query}`)
      .then((res) => res.json())
      .then((data) => setDocuments(data.documents));
  }, [currentFolderId]);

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

  function openFolder(folder: Folder) {
    setFolderPath((prev) => [...prev, folder]);
  }

  function goToBreadcrumb(index: number) {
    // index -1 means the root ("자료실")
    setFolderPath((prev) => prev.slice(0, index + 1));
  }

  function statusLabel(doc: DocumentMeta) {
    if (doc.status === "translating") return "번역 중...";
    if (doc.status === "error") return "오류";
    if (doc.status === "extracting") return "처리 중...";
    return `${doc.pageCount}페이지`;
  }

  const folderLabel = currentFolder
    ? ["자료실", ...folderPath.map((f) => f.name)].join(" / ")
    : "자료실 (미지정)";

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
        <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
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
          {subfolders.map((folder) => (
            <div
              key={folder.id}
              className="group relative flex flex-col items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-4 hover:bg-neutral-900"
            >
              <button
                onClick={() => handleDeleteFolder(folder.id, folder.name)}
                className="absolute right-2 top-2 hidden h-5 w-5 items-center justify-center rounded text-neutral-500 hover:bg-neutral-800 hover:text-red-400 group-hover:flex"
                aria-label="폴더 삭제"
                title="폴더 삭제"
              >
                ×
              </button>
              <button onClick={() => openFolder(folder)} className="text-3xl">
                📁
              </button>
              <NameEditor
                value={folder.name}
                onSave={(name) => handleRenameFolder(folder.id, name)}
                className="text-sm text-neutral-200"
              />
            </div>
          ))}
          {subfolders.length === 0 && !creatingFolder && (
            <p className="col-span-full text-sm text-neutral-600">하위 폴더가 없어요.</p>
          )}
        </div>

        <h2 className="mb-3 text-sm font-medium text-neutral-400">문서</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="group relative flex flex-col items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900/60 p-4 hover:bg-neutral-900"
            >
              <button
                onClick={() => handleDeleteDocument(doc.id, doc.name)}
                className="absolute right-2 top-2 hidden h-5 w-5 items-center justify-center rounded text-neutral-500 hover:bg-neutral-800 hover:text-red-400 group-hover:flex"
                aria-label="문서 삭제"
                title="문서 삭제"
              >
                ×
              </button>
              <Link href={`/library/${doc.id}`} className="text-3xl">
                📄
              </Link>
              <NameEditor
                value={doc.name}
                onSave={(name) => handleRenameDocument(doc.id, name)}
                className="text-center text-sm text-neutral-200"
              />
              <p className="text-center text-xs text-neutral-600">{statusLabel(doc)}</p>
            </div>
          ))}
          {documents.length === 0 && <p className="col-span-full text-sm text-neutral-600">문서가 없어요.</p>}
        </div>
      </main>

      {showUpload && (
        <UploadDialog folderId={currentFolderId} folderLabel={folderLabel} onClose={() => setShowUpload(false)} />
      )}
    </div>
  );
}
