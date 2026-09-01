"use client";

import { useState } from "react";

interface ItemMenuProps {
  onRename: () => void;
  onMove: () => void;
  onDelete: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ItemMenu({ onRename, onMove, onDelete, open, onOpenChange }: ItemMenuProps) {
  return (
    <div className="relative">
      <button
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onOpenChange(!open);
        }}
        className="flex h-6 w-6 items-center justify-center rounded text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100"
        aria-label="더보기"
        title="더보기"
      >
        ⋯
      </button>
      {open && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={(e) => {
              e.stopPropagation();
              onOpenChange(false);
            }}
          />
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-0 z-20 mt-1 w-32 overflow-hidden rounded border border-neutral-800 bg-neutral-900 text-left shadow-lg"
          >
            <button
              onClick={() => {
                onOpenChange(false);
                onRename();
              }}
              className="block w-full px-3 py-2 text-left text-sm text-neutral-200 hover:bg-neutral-800"
            >
              이름 변경
            </button>
            <button
              onClick={() => {
                onOpenChange(false);
                onMove();
              }}
              className="block w-full px-3 py-2 text-left text-sm text-neutral-200 hover:bg-neutral-800"
            >
              이동
            </button>
            <button
              onClick={() => {
                onOpenChange(false);
                onDelete();
              }}
              className="block w-full px-3 py-2 text-left text-sm text-red-400 hover:bg-neutral-800"
            >
              삭제
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// Small helper so callers can manage "which item's menu is open" with one
// piece of state instead of one useState per card.
export function useOpenMenu() {
  const [openId, setOpenId] = useState<string | null>(null);
  return {
    isOpen: (id: string) => openId === id,
    toggle: (id: string, open: boolean) => setOpenId(open ? id : null),
  };
}
