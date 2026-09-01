"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

interface UploadDialogProps {
  folderId: string | null;
  folderLabel: string;
  onClose: () => void;
}

export default function UploadDialog({ folderId, folderLabel, onClose }: UploadDialogProps) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file) return;

    setLoading(true);
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("name", name || file.name);
    if (folderId) formData.append("folderId", folderId);

    try {
      const res = await fetch("/api/library/documents", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "업로드에 실패했습니다.");
      router.push(`/library/${data.document.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-neutral-800 bg-neutral-900 p-6"
      >
        <h2 className="text-sm font-medium text-neutral-200">PDF 업로드</h2>
        <p className="text-xs text-neutral-500">업로드 위치: {folderLabel}</p>

        <input
          type="file"
          accept="application/pdf"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            if (f && !name) setName(f.name.replace(/\.pdf$/i, ""));
          }}
          className="text-sm text-neutral-300 file:mr-3 file:rounded file:border-0 file:bg-neutral-800 file:px-3 file:py-1.5 file:text-neutral-200"
        />

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-neutral-500">문서 이름</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-neutral-200"
          />
        </label>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded px-3 py-1.5 text-sm text-neutral-400 hover:bg-neutral-800"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={!file || loading}
            className="rounded bg-blue-600 px-4 py-1.5 text-sm text-white hover:bg-blue-500 disabled:opacity-40"
          >
            {loading ? "업로드 중..." : "업로드"}
          </button>
        </div>
      </form>
    </div>
  );
}
