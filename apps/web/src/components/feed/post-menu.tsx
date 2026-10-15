"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { MoreIcon } from "./post-icons";

export function PostMenu({
  post,
  onDeleted,
  onArchived,
  onUnfollowed,
}: {
  post: PostItem;
  onDeleted?: () => void;
  onArchived?: () => void;
  onUnfollowed?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const isOwn = Boolean(post.isOwn);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function copyLink() {
    const origin = window.location.origin;
    const url = post.author
      ? `${origin}/${post.author.username}?post=${encodeURIComponent(post.id)}`
      : `${origin}/?post=${encodeURIComponent(post.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy link");
    }
  }

  async function archive() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.archivePost(post.id);
      setOpen(false);
      onArchived?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not archive");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    if (!window.confirm("Delete this post? This can’t be undone.")) return;
    setBusy(true);
    setError(null);
    try {
      await api.deletePost(post.id);
      setOpen(false);
      onDeleted?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete");
    } finally {
      setBusy(false);
    }
  }

  async function unfollow() {
    if (!post.author || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.unfollow(post.author.username);
      setOpen(false);
      onUnfollowed?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not unfollow");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setError(null);
          setOpen((v) => !v);
        }}
        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--z-text)] transition-colors hover:bg-[var(--z-hover)]"
      >
        <MoreIcon />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-10 z-30 w-56 overflow-hidden rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)]"
        >
          {isOwn ? (
            <>
              <MenuItem danger onClick={() => void remove()} disabled={busy}>
                Delete
              </MenuItem>
              <MenuItem onClick={() => void archive()} disabled={busy}>
                Archive
              </MenuItem>
            </>
          ) : post.author ? (
            <MenuItem danger onClick={() => void unfollow()} disabled={busy}>
              Unfollow @{post.author.username}
            </MenuItem>
          ) : null}
          <MenuItem onClick={() => void copyLink()}>
            {copied ? "Link copied" : "Copy link"}
          </MenuItem>
          <MenuItem onClick={() => setOpen(false)}>Cancel</MenuItem>
          {error ? (
            <p className="border-t border-[var(--z-border)] px-3 py-2 text-xs text-[var(--z-danger)]">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({
  children,
  onClick,
  danger,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={[
        "block w-full border-b border-[var(--z-border)] px-3 py-3 text-center text-sm font-semibold last:border-b-0 disabled:opacity-50",
        danger
          ? "text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
          : "text-[var(--z-text)] hover:bg-[var(--z-hover)]",
      ].join(" ")}
    >
      {children}
    </button>
  );
}
