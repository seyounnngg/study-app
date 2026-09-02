"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { UploadIcon } from "@/components/icons";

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
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-white/[0.08] bg-neutral-900 p-6 shadow-2xl shadow-black/50"
      >
        <div>
          <h2 className="text-sm font-medium text-neutral-200">PDF 업로드</h2>
          <p className="mt-0.5 text-xs text-neutral-500">업로드 위치: {folderLabel}</p>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/[0.14] bg-neutral-950/40 px-4 py-7 text-center transition-colors hover:border-indigo-400/50 hover:bg-neutral-900">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/10" aria-hidden>
            <UploadIcon className="h-5 w-5 text-indigo-400" />
          </span>
          <span className="max-w-full truncate text-sm text-neutral-300">{file ? file.name : "PDF 파일을 선택하세요"}</span>
          <span className="text-xs text-neutral-600">최대 20MB</span>
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFile(f);
              if (f && !name) setName(f.name.replace(/\.pdf$/i, ""));
            }}
            className="hidden"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-neutral-500">문서 이름</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-white/[0.1] bg-neutral-950 px-2.5 py-1.5 text-neutral-200 outline-none focus:border-indigo-500"
          />
        </label>

        {error && <p className="text-sm text-red-400">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-sm text-neutral-400 transition-colors hover:bg-white/[0.06]"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={!file || loading}
            className="rounded-lg bg-gradient-to-b from-indigo-500 to-indigo-600 px-4 py-1.5 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] ring-1 ring-indigo-400/30 transition-all hover:from-indigo-400 hover:to-indigo-500 disabled:opacity-40"
          >
            {loading ? "업로드 중..." : "업로드"}
          </button>
        </div>
      </form>
    </div>
  );
}
