"use client";

import { useState } from "react";
import { FolderIcon, UploadIcon, PlusIcon } from "@/components/icons";

interface CreateMenuProps {
  onCreateFolder?: () => void;
  onUpload: () => void;
}

export default function CreateMenu({ onCreateFolder, onUpload }: CreateMenuProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative h-full">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex h-full min-h-[9.5rem] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.16] bg-white/[0.02] p-3 text-neutral-400 transition-colors hover:border-white/[0.3] hover:bg-white/[0.04] hover:text-neutral-200"
      >
        <PlusIcon className="h-5 w-5" />
        <span className="text-sm font-medium">새로 만들기</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute left-0 top-full z-20 mt-2 w-52 overflow-hidden rounded-2xl border border-white/[0.08] bg-neutral-900 p-1.5 shadow-2xl shadow-black/50">
            <button
              onClick={() => {
                setOpen(false);
                onUpload();
              }}
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-sm text-neutral-200 transition-colors hover:bg-white/[0.06]"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10" aria-hidden>
                <UploadIcon className="h-4 w-4 text-indigo-400" />
              </span>
              PDF·문서 업로드
            </button>
            {onCreateFolder && (
              <button
                onClick={() => {
                  setOpen(false);
                  onCreateFolder();
                }}
                className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-sm text-neutral-200 transition-colors hover:bg-white/[0.06]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10" aria-hidden>
                  <FolderIcon className="h-4 w-4 text-amber-400" />
                </span>
                새 폴더
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
