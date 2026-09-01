"use client";

import { useState } from "react";

interface NameEditorProps {
  value: string;
  onSave: (name: string) => void;
  className?: string;
  // Uncontrolled by default (click-to-edit). Pass both to let a parent
  // (e.g. an "..." menu's "이름 변경") trigger edit mode externally.
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
}

export default function NameEditor({ value, onSave, className, editing: editingProp, onEditingChange }: NameEditorProps) {
  const [editingState, setEditingState] = useState(false);
  const [draft, setDraft] = useState(value);
  const editing = editingProp ?? editingState;

  // Externally-triggered edit (e.g. from an "..." menu) needs draft reset to
  // the latest value on the transition into edit mode. Adjust during render
  // (React's documented pattern) rather than an effect, since this only
  // needs to run on the false->true transition, not every render.
  const [prevEditing, setPrevEditing] = useState(editing);
  if (editing !== prevEditing) {
    setPrevEditing(editing);
    if (editing) setDraft(value);
  }

  function setEditing(next: boolean) {
    setEditingState(next);
    onEditingChange?.(next);
  }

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
