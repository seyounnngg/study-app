"use client";

import { useState } from "react";
import { MoreIcon } from "@/components/icons";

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
        className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-950/70 text-neutral-300 shadow-sm backdrop-blur-sm transition-colors hover:bg-neutral-800 hover:text-neutral-100"
        aria-label="더보기"
        title="더보기"
      >
        <MoreIcon className="h-4 w-4" />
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
            className="absolute right-0 z-20 mt-1.5 w-36 overflow-hidden rounded-xl border border-white/[0.08] bg-neutral-900 text-left shadow-xl shadow-black/40"
          >
            <button
              onClick={() => {
                onOpenChange(false);
                onRename();
              }}
              className="block w-full px-3.5 py-2.5 text-left text-sm text-neutral-200 hover:bg-neutral-800/80"
            >
              이름 변경
            </button>
            <button
              onClick={() => {
                onOpenChange(false);
                onMove();
              }}
              className="block w-full px-3.5 py-2.5 text-left text-sm text-neutral-200 hover:bg-neutral-800/80"
            >
              이동
            </button>
            <button
              onClick={() => {
                onOpenChange(false);
                onDelete();
              }}
              className="block w-full px-3.5 py-2.5 text-left text-sm text-red-400 hover:bg-neutral-800/80"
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
