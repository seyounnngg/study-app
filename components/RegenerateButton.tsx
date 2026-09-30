"use client";

export default function RegenerateButton({
  onClick,
  loading,
  disabled,
  title,
}: {
  onClick: () => void;
  loading: boolean;
  disabled?: boolean;
  title: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading || disabled}
      className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded border border-neutral-700 text-xs text-neutral-400 hover:bg-neutral-900 disabled:opacity-40"
      title={title}
      aria-label={title}
    >
      <span className={loading ? "inline-block animate-spin" : undefined}>↻</span>
    </button>
  );
}
