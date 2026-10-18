"use client";

import { useId, useRef, useState, type ReactNode } from "react";

type Props = {
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  children?: ReactNode;
  className?: string;
  hint?: string;
};

export function MediaDropzone({
  accept,
  multiple,
  disabled,
  onFiles,
  children,
  className = "",
  hint = "Images 8MB · Video 50MB",
}: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function emit(list: FileList | File[] | null) {
    if (!list || list.length === 0) return;
    onFiles(Array.from(list));
  }

  return (
    <div
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      aria-describedby={`${id}-hint`}
      onKeyDown={(e) => {
        if (disabled) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onClick={() => {
        if (!disabled) inputRef.current?.click();
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!disabled) emit(e.dataTransfer.files);
      }}
      className={[
        "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center transition-[background-color,border-color,transform] duration-[var(--z-dur-fast)]",
        dragging
          ? "border-[var(--z-like)] bg-[var(--z-accent-soft)] scale-[1.01]"
          : "border-[var(--z-border)] bg-[var(--z-surface)] hover:bg-[var(--z-hover)]",
        disabled ? "pointer-events-none opacity-50" : "",
        className,
      ].join(" ")}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          emit(e.target.files);
          e.target.value = "";
        }}
      />
      {children ?? (
        <>
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--z-create-grad)] text-white shadow-lg">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" d="M12 16V4m0 0 4 4m-4-4-4 4M4 16.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5" />
            </svg>
          </span>
          <div>
            <p className="text-[16px] font-semibold tracking-[-0.02em]">
              {dragging ? "Drop to add" : "Drag and drop photos or videos here"}
            </p>
            <p className="mt-1 text-[13px] text-[var(--z-muted)]">
              or select from your computer
            </p>
          </div>
          <p id={`${id}-hint`} className="text-[11px] text-[var(--z-muted)]">
            {hint}
          </p>
        </>
      )}
    </div>
  );
}
