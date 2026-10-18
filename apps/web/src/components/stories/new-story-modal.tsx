"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { CloseFriendList, StorySticker } from "@/lib/types";
import { Modal } from "@/components/profile/modal";
import { Button } from "@/components/ui/button";

const ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;
const TTL_OPTIONS = [
  { hours: 12, label: "12h" },
  { hours: 24, label: "24h" },
  { hours: 48, label: "48h" },
  { hours: 168, label: "7d" },
];

function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function NewStoryModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [closeFriendsOnly, setCloseFriendsOnly] = useState(false);
  const [lists, setLists] = useState<CloseFriendList[]>([]);
  const [listId, setListId] = useState<string>("");
  const [ttlHours, setTtlHours] = useState(24);
  const [stickerText, setStickerText] = useState("");
  const [mention, setMention] = useState("");
  const [pollQ, setPollQ] = useState("");
  const [pollA, setPollA] = useState("");
  const [pollB, setPollB] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!open) reset();
    else {
      void api
        .listCloseFriendLists()
        .then((rows) => {
          setLists(rows);
          setListId(rows[0]?.id ?? "");
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function reset() {
    setFile(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setCaption("");
    setCloseFriendsOnly(false);
    setTtlHours(24);
    setStickerText("");
    setMention("");
    setPollQ("");
    setPollA("");
    setPollB("");
    setError(null);
    setDragging(false);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function pickFile(f: File | null) {
    setError(null);
    if (preview) URL.revokeObjectURL(preview);
    if (!f) {
      setFile(null);
      setPreview(null);
      return;
    }
    if (!ACCEPT.split(",").includes(f.type)) {
      setError("Use an image (JPEG/PNG/WebP/GIF) or video (MP4/WebM/MOV)");
      setFile(null);
      setPreview(null);
      return;
    }
    const isVideo = f.type.startsWith("video/");
    const max = isVideo ? MAX_VIDEO : MAX_IMAGE;
    if (f.size > max) {
      setError(
        isVideo
          ? "Video must be 50MB or smaller"
          : "Image must be 8MB or smaller",
      );
      setFile(null);
      setPreview(null);
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  function buildStickers(): StorySticker[] {
    const stickers: StorySticker[] = [];
    if (stickerText.trim()) {
      stickers.push({ type: "text", text: stickerText.trim() });
    }
    if (mention.trim()) {
      stickers.push({
        type: "mention",
        username: mention.replace(/^@/, "").trim().toLowerCase(),
      });
    }
    if (pollQ.trim() && pollA.trim() && pollB.trim()) {
      stickers.push({
        type: "poll",
        question: pollQ.trim(),
        options: [pollA.trim(), pollB.trim()],
      });
    }
    return stickers;
  }

  const isVideo = Boolean(file?.type.startsWith("video/"));

  return (
    <Modal
      open={open}
      title="New story"
      onClose={() => {
        reset();
        onClose();
      }}
      size="lg"
    >
      <div className="space-y-4 p-5">
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />

        {!preview ? (
          <div
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            onClick={() => inputRef.current?.click()}
            onDragEnter={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              if (e.currentTarget.contains(e.relatedTarget as Node)) return;
              setDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files?.[0] ?? null);
            }}
            className={[
              "flex h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-[var(--z-radius)] border border-dashed px-4 text-center transition-colors",
              dragging
                ? "border-[var(--z-accent)] bg-[var(--z-accent-soft)]"
                : "border-[var(--z-border)] bg-[var(--z-surface-soft)] hover:bg-[var(--z-hover)]",
            ].join(" ")}
          >
            <span className="font-display text-base font-semibold tracking-tight">
              {dragging ? "Drop to add" : "Drag photo or video"}
            </span>
            <span className="text-xs text-[var(--z-muted)]">
              Images 8MB · Video 50MB · tap to browse
            </span>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-[var(--z-radius)] bg-black">
            {isVideo ? (
              <video
                src={preview}
                className="mx-auto max-h-72 w-full object-contain"
                controls
                playsInline
                muted
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview}
                alt="Story preview"
                className="mx-auto max-h-72 w-full object-contain"
              />
            )}
            {file ? (
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent px-3 pb-3 pt-10">
                <p className="truncate text-xs text-white/85">
                  {isVideo ? "Video" : "Photo"} · {formatBytes(file.size)}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => pickFile(null)}
                    className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : null}
            {busy ? (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/25 border-t-white" />
              </div>
            ) : null}
          </div>
        )}

        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          maxLength={2200}
          placeholder="Caption (optional)"
          disabled={busy}
          className="h-11 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3.5 text-sm outline-none focus:border-[var(--z-accent)] focus:ring-[3px] focus:ring-[var(--z-ring)]"
        />

        <div>
          <p className="mb-1.5 text-xs font-semibold text-[var(--z-muted)]">
            Expires in
          </p>
          <div className="flex flex-wrap gap-1.5">
            {TTL_OPTIONS.map((o) => (
              <button
                key={o.hours}
                type="button"
                disabled={busy}
                onClick={() => setTtlHours(o.hours)}
                className={[
                  "rounded-full px-3 py-1 text-xs font-semibold",
                  ttlHours === o.hours
                    ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                    : "border border-[var(--z-border)] text-[var(--z-muted)]",
                ].join(" ")}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={closeFriendsOnly}
            disabled={busy}
            onChange={(e) => setCloseFriendsOnly(e.target.checked)}
            className="h-4 w-4 accent-[var(--z-accent)]"
          />
          Close Friends only
        </label>

        {closeFriendsOnly && lists.length > 0 ? (
          <select
            value={listId}
            disabled={busy}
            onChange={(e) => setListId(e.target.value)}
            className="h-10 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm"
          >
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l.membersCount})
              </option>
            ))}
          </select>
        ) : null}

        <div className="space-y-2 rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface-soft)] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
            Stickers
          </p>
          <input
            value={stickerText}
            onChange={(e) => setStickerText(e.target.value)}
            disabled={busy}
            placeholder="Text sticker"
            className="h-9 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm"
          />
          <input
            value={mention}
            onChange={(e) => setMention(e.target.value)}
            disabled={busy}
            placeholder="@mention"
            className="h-9 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm"
          />
          <input
            value={pollQ}
            onChange={(e) => setPollQ(e.target.value)}
            disabled={busy}
            placeholder="Poll question"
            className="h-9 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              value={pollA}
              onChange={(e) => setPollA(e.target.value)}
              disabled={busy}
              placeholder="Option A"
              className="h-9 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm"
            />
            <input
              value={pollB}
              onChange={(e) => setPollB(e.target.value)}
              disabled={busy}
              placeholder="Option B"
              className="h-9 rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm"
            />
          </div>
        </div>

        {error ? (
          <p className="rounded-[var(--z-radius-sm)] border border-[var(--z-danger)]/30 bg-[var(--z-danger-soft)] px-3 py-2 text-sm text-[var(--z-danger)]">
            {error}
          </p>
        ) : null}

        <Button
          className="w-full"
          disabled={!file || busy}
          onClick={() => {
            if (!file) return;
            setBusy(true);
            setError(null);
            const stickers = buildStickers();
            void api
              .createStory({
                file,
                caption,
                closeFriendsOnly,
                closeFriendsListId:
                  closeFriendsOnly && listId ? listId : undefined,
                ttlHours,
                stickers: stickers.length ? stickers : undefined,
              })
              .then(() => {
                reset();
                onCreated();
              })
              .catch((err) => {
                setError(
                  err instanceof ApiError
                    ? err.message
                    : "Could not share story",
                );
              })
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Sharing…" : "Share to story"}
        </Button>
      </div>
    </Modal>
  );
}
