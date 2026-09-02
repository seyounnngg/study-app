"use client";

import { useState } from "react";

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
        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm shadow-blue-950/40 transition-colors hover:bg-blue-500 active:bg-blue-700"
      >
        <span aria-hidden>+</span> 새로 만들기
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-2 w-48 overflow-hidden rounded-xl border border-neutral-800 bg-neutral-900 shadow-xl shadow-black/40">
            {onCreateFolder && (
              <button
                onClick={() => {
                  setOpen(false);
                  onCreateFolder();
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-neutral-200 hover:bg-neutral-800/80"
              >
                <span aria-hidden>📁</span> 새 폴더
              </button>
            )}
            <button
              onClick={() => {
                setOpen(false);
                onUpload();
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm text-neutral-200 hover:bg-neutral-800/80"
            >
              <span aria-hidden>📄</span> PDF·문서 업로드
            </button>
          </div>
        </>
      )}
    </div>
  );
}
