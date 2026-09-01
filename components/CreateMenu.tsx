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
        className="rounded bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-500"
      >
        + 새로 만들기
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded border border-neutral-800 bg-neutral-900 shadow-lg">
            {onCreateFolder && (
              <button
                onClick={() => {
                  setOpen(false);
                  onCreateFolder();
                }}
                className="block w-full px-3 py-2 text-left text-sm text-neutral-200 hover:bg-neutral-800"
              >
                📁 새 폴더
              </button>
            )}
            <button
              onClick={() => {
                setOpen(false);
                onUpload();
              }}
              className="block w-full px-3 py-2 text-left text-sm text-neutral-200 hover:bg-neutral-800"
            >
              📄 PDF·문서 업로드
            </button>
          </div>
        </>
      )}
    </div>
  );
}
