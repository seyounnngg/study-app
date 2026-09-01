"use client";

import { useState } from "react";

interface NameEditorProps {
  value: string;
  onSave: (name: string) => void;
  className?: string;
}

export default function NameEditor({ value, onSave, className }: NameEditorProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  function save() {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed && trimmed !== value) onSave(trimmed);
    else setDraft(value);
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && save()}
        onClick={(e) => e.stopPropagation()}
        className={`rounded border border-neutral-700 bg-neutral-900 px-1.5 py-0.5 ${className ?? ""}`}
      />
    );
  }

  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        setDraft(value);
        setEditing(true);
      }}
      className={`truncate hover:underline ${className ?? ""}`}
      title="클릭해서 이름 변경"
    >
      {value}
    </button>
  );
}
