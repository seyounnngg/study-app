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
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-b from-indigo-500 to-indigo-600 py-2 pl-3 pr-4 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] ring-1 ring-indigo-400/30 transition-all hover:from-indigo-400 hover:to-indigo-500 hover:shadow-lg hover:shadow-indigo-950/40 active:from-indigo-600 active:to-indigo-600"
      >
        <span
          aria-hidden
          className="flex h-4 w-4 items-center justify-center rounded-full bg-white/20 transition-transform group-hover:rotate-90"
        >
          <PlusIcon className="h-2.5 w-2.5" />
        </span>
        새로 만들기
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 w-52 overflow-hidden rounded-2xl border border-white/[0.08] bg-neutral-900 p-1.5 shadow-2xl shadow-black/50">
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
          </div>
        </>
      )}
    </div>
  );
}
