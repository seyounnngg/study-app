"use client";

import { useEffect, useState } from "react";
import { FolderIcon } from "@/components/icons";
import type { Folder } from "@/lib/library/types";

interface FolderPickerProps {
  title: string;
  // When moving a folder, pass its id so it (and its whole subtree) can't be
  // selected as the destination — that would create a cycle.
  excludeSubtreeOf?: string;
  onSelect: (folderId: string | null) => void;
  onClose: () => void;
}

function subtreeIds(folders: Folder[], rootId: string): Set<string> {
  const byParent = new Map<string | null, Folder[]>();
  for (const folder of folders) {
    const siblings = byParent.get(folder.parentId) ?? [];
    siblings.push(folder);
    byParent.set(folder.parentId, siblings);
  }
  const ids = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const id = queue.pop()!;
    for (const child of byParent.get(id) ?? []) {
      if (!ids.has(child.id)) {
        ids.add(child.id);
        queue.push(child.id);
      }
    }
  }
  return ids;
}

interface TreeNode {
  folder: Folder;
  depth: number;
}

function buildTree(folders: Folder[]): TreeNode[] {
  const byParent = new Map<string | null, Folder[]>();
  for (const folder of folders) {
    const siblings = byParent.get(folder.parentId) ?? [];
    siblings.push(folder);
    byParent.set(folder.parentId, siblings);
  }

  const nodes: TreeNode[] = [];
  function walk(parentId: string | null, depth: number) {
    const children = (byParent.get(parentId) ?? []).sort((a, b) => a.name.localeCompare(b.name));
    for (const child of children) {
      nodes.push({ folder: child, depth });
      walk(child.id, depth + 1);
    }
  }
  walk(null, 0);
  return nodes;
}

export default function FolderPicker({ title, excludeSubtreeOf, onSelect, onClose }: FolderPickerProps) {
  const [folders, setFolders] = useState<Folder[] | null>(null);

  useEffect(() => {
    fetch("/api/library/folders?all=true")
      .then((res) => res.json())
      .then((data) => setFolders(data.folders));
  }, []);

  const tree = folders ? buildTree(folders) : [];
  const excluded = folders && excludeSubtreeOf ? subtreeIds(folders, excludeSubtreeOf) : null;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[70vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-neutral-900 shadow-2xl shadow-black/50"
      >
        <div className="border-b border-white/[0.06] px-4 py-3 text-sm font-medium text-neutral-200">{title}</div>
        <div className="flex-1 overflow-auto py-1.5">
          <button
            onClick={() => onSelect(null)}
            className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-neutral-200 hover:bg-white/[0.06]"
          >
            <FolderIcon className="h-4 w-4 text-neutral-500" /> 미지정 (최상위)
          </button>
          {folders === null && <p className="px-4 py-2.5 text-sm text-neutral-600">불러오는 중...</p>}
          {tree.map(({ folder, depth }) => {
            const disabled = excluded?.has(folder.id) ?? false;
            return (
              <button
                key={folder.id}
                disabled={disabled}
                onClick={() => onSelect(folder.id)}
                style={{ paddingLeft: `${16 + depth * 16}px` }}
                className={`flex w-full items-center gap-2.5 py-2.5 pr-4 text-left text-sm ${
                  disabled ? "cursor-not-allowed text-neutral-700" : "text-neutral-200 hover:bg-white/[0.06]"
                }`}
              >
                <FolderIcon className={`h-4 w-4 ${disabled ? "text-neutral-800" : "text-amber-400/80"}`} />
                {folder.name}
              </button>
            );
          })}
        </div>
        <div className="border-t border-white/[0.06] px-4 py-2.5 text-right">
          <button onClick={onClose} className="text-sm text-neutral-500 transition-colors hover:text-neutral-300">
            취소
          </button>
        </div>
      </div>
    </div>
  );
}
