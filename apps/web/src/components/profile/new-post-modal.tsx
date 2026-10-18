"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { isVideoMedia } from "@/lib/media-kind";
import type { MediaKind } from "@/lib/types";
import { useUploadQueue } from "@/providers/upload-queue-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modal } from "./modal";

const ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;

function kindOf(file: File): MediaKind {
  return file.type.startsWith("video/") ? "VIDEO" : "IMAGE";
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function NewPostModal({
  open,
  onClose,
  onQueued,
}: {
  open: boolean;
  onClose: () => void;
  /** Fired when the post is handed to the background upload queue */
  onQueued?: () => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const transferredBlobs = useRef(new Set<string>());
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [altText, setAltText] = useState("");
  const [location, setLocation] = useState("");
  const [asReel, setAsReel] = useState(false);
  const [alsoOnFeed, setAlsoOnFeed] = useState(false);
  const [audioTitle, setAudioTitle] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [tagChips, setTagChips] = useState<string[]>([]);
  const [tagSuggestions, setTagSuggestions] = useState<
    { username: string; fullName: string | null }[]
  >([]);
  const [draftBanner, setDraftBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const { enqueuePost } = useUploadQueue();
  const draftTimer = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode("upload");
    setFiles([]);
    setPreviewUrl(null);
    setImageUrl("");
    setCaption("");
    setAltText("");
    setLocation("");
    setAsReel(false);
    setAlsoOnFeed(false);
    setAudioTitle("");
    setTagsInput("");
    setTagChips([]);
    setTagSuggestions([]);
    setDraftBanner(null);
    setError(null);
    setDragging(false);
    setShowUrl(false);

    void api
      .getDraft()
      .then((draft) => {
        if (!draft) return;
        const has =
          (draft.caption && draft.caption.length) ||
          (draft.altText && draft.altText.length) ||
          draft.mediaUrls.length;
        if (!has) return;
        if (!window.confirm("You have a saved draft. Resume it?")) return;
        setCaption(draft.caption ?? "");
        setAltText(draft.altText ?? "");
        if (draft.mediaUrls[0]) {
          setMode("url");
          setShowUrl(true);
          setImageUrl(draft.mediaUrls[0]);
          setPreviewUrl(draft.mediaUrls[0]);
        }
        setDraftBanner("Draft restored — edits autosave.");
      })
      .catch(() => undefined);
  }, [open]);

  useEffect(() => {
    const primary = files[0];
    if (!primary) {
      return;
    }
    const url = URL.createObjectURL(primary);
    setPreviewUrl(url);
    return () => {
      if (transferredBlobs.current.has(url)) {
        transferredBlobs.current.delete(url);
        return;
      }
      URL.revokeObjectURL(url);
    };
  }, [files]);

  useEffect(() => {
    if (!open) return;
    if (draftTimer.current) window.clearTimeout(draftTimer.current);
    draftTimer.current = window.setTimeout(() => {
      const urls =
        mode === "url" && imageUrl.trim() ? [imageUrl.trim()] : undefined;
      if (
        !caption.trim() &&
        !altText.trim() &&
        !(urls && urls.length) &&
        !files.length
      ) {
        return;
      }
      void api
        .upsertDraft({
          caption: caption.trim() || null,
          altText: altText.trim() || null,
          ...(urls ? { mediaUrls: urls } : {}),
        })
        .catch(() => undefined);
    }, 900);
    return () => {
      if (draftTimer.current) window.clearTimeout(draftTimer.current);
    };
  }, [open, caption, altText, imageUrl, mode, files.length]);

  function pickFiles(list: FileList | File[] | null) {
    setError(null);
    setShowUrl(false);
    setMode("upload");
    setImageUrl("");
    if (!list || list.length === 0) {
      setFiles([]);
      setPreviewUrl(null);
      return;
    }
    const allowed = ACCEPT.split(",");
    const next: File[] = [];
    for (const raw of Array.from(list).slice(0, 10)) {
      if (!allowed.includes(raw.type)) {
        setError("Use images (JPEG/PNG/WebP/GIF) or videos (MP4/WebM/MOV)");
        setFiles([]);
        return;
      }
      const max = kindOf(raw) === "VIDEO" ? MAX_VIDEO : MAX_IMAGE;
      if (raw.size > max) {
        setError(
          kindOf(raw) === "VIDEO"
            ? "Each video must be 50MB or smaller"
            : "Each image must be 8MB or smaller",
        );
        setFiles([]);
        return;
      }
      next.push(raw);
    }
    setFiles(next);
  }

  function clearMedia() {
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setFiles([]);
    setImageUrl("");
    setPreviewUrl(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  useEffect(() => {
    const term = tagsInput.trim().replace(/^@/, "");
    if (term.length < 1) {
      setTagSuggestions([]);
      return;
    }
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(term)
        .then((rows) =>
          setTagSuggestions(
            rows
              .filter((r) => !tagChips.includes(r.username))
              .slice(0, 6)
              .map((r) => ({ username: r.username, fullName: r.fullName })),
          ),
        )
        .catch(() => setTagSuggestions([]));
    }, 200);
    return () => window.clearTimeout(t);
  }, [tagsInput, tagChips]);

  function addTagChip(username: string) {
    const u = username.replace(/^@/, "").trim().toLowerCase();
    if (!u || tagChips.includes(u)) return;
    setTagChips((prev) => [...prev, u].slice(0, 20));
    setTagsInput("");
    setTagSuggestions([]);
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const fromInput = tagsInput
        .split(/[\s,]+/)
        .map((t) => t.replace(/^@/, "").trim().toLowerCase())
        .filter(Boolean);
      const taggedUsernames = [...new Set([...tagChips, ...fromInput])];
      const locationValue = location.trim() || undefined;
      if (mode === "upload") {
        if (!files.length || !previewUrl) {
          throw new ApiError("Choose a photo or video to upload", 400);
        }
        // Hand blob to the upload queue; effect cleanup must not revoke it
        transferredBlobs.current.add(previewUrl);
        enqueuePost({
          file: files[0],
          files,
          previewUrl,
          caption,
          altText,
          location: locationValue,
          taggedUsernames,
          isReel: asReel,
          alsoOnFeed: asReel ? alsoOnFeed : true,
          audioTitle: asReel ? audioTitle.trim() || undefined : undefined,
        });
        setFiles([]);
        setPreviewUrl(null);
        if (inputRef.current) inputRef.current.value = "";
      } else {
        const finalUrl = imageUrl.trim();
        if (!finalUrl) throw new ApiError("Enter a media URL", 400);
        enqueuePost({
          imageUrl: finalUrl,
          previewUrl: finalUrl,
          caption,
          altText,
          location: locationValue,
          taggedUsernames,
          isReel: asReel,
          alsoOnFeed: asReel ? alsoOnFeed : true,
          audioTitle: asReel ? audioTitle.trim() || undefined : undefined,
        });
      }
      onQueued?.();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create post");
    }
  }

  const canSubmit =
    mode === "upload" ? files.length > 0 : Boolean(imageUrl.trim());
  const preview =
    mode === "upload" ? previewUrl : imageUrl.trim() || null;
  const previewIsVideo =
    (files[0] && kindOf(files[0]) === "VIDEO") ||
    isVideoMedia(undefined, preview);
  const hasMedia = Boolean(preview);
  const pending = false;

  return (
    <Modal open={open} title="New post" onClose={onClose} size="xl">
      <form onSubmit={onSubmit} className="flex flex-col">
        <div className="grid min-h-0 flex-1 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Media stage */}
          <div className="relative border-b border-[var(--z-border)] bg-[var(--z-surface-soft)] lg:border-b-0 lg:border-r">
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept={ACCEPT}
              multiple
              className="sr-only"
              onChange={(e) => pickFiles(e.target.files)}
            />

            {!hasMedia ? (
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
                  pickFiles(e.dataTransfer.files);
                }}
                className={[
                  "flex min-h-[280px] cursor-pointer flex-col items-center justify-center gap-4 px-6 py-12 text-center transition-colors sm:min-h-[360px] lg:min-h-[440px]",
                  dragging
                    ? "bg-[var(--z-accent-soft)]"
                    : "hover:bg-[color-mix(in_srgb,var(--z-surface-soft)_70%,var(--z-hover))]",
                ].join(" ")}
              >
                <span
                  className={[
                    "flex h-14 w-14 items-center justify-center rounded-2xl border transition-colors",
                    dragging
                      ? "border-[var(--z-accent)] bg-[var(--z-surface)] text-[var(--z-accent)]"
                      : "border-[var(--z-border)] bg-[var(--z-surface)] text-[var(--z-muted)]",
                  ].join(" ")}
                  aria-hidden
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-6 w-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 16V4m0 0 4 4m-4-4-4 4M4 16.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5"
                    />
                  </svg>
                </span>
                <div>
                  <p className="font-display text-lg font-semibold tracking-[-0.03em] text-[var(--z-text)]">
                    {dragging ? "Drop to add" : "Drag media here"}
                  </p>
                  <p className="mt-1.5 text-sm text-[var(--z-muted)]">
                    or click to browse your library
                  </p>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  <span className="rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--z-muted)]">
                    Photo · 8MB
                  </span>
                  <span className="rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--z-muted)]">
                    Video · 50MB
                  </span>
                  <span className="rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--z-muted)]">
                    MP4 · WebM · MOV
                  </span>
                </div>
              </div>
            ) : (
              <div className="relative flex min-h-[280px] items-center justify-center bg-[#171923] sm:min-h-[360px] lg:min-h-[440px]">
                {previewIsVideo ? (
                  <video
                    src={preview!}
                    className="max-h-[min(58dvh,440px)] w-full object-contain"
                    controls
                    playsInline
                    muted
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={preview!}
                    alt="Preview"
                    className="max-h-[min(58dvh,440px)] w-full object-contain"
                    onError={() =>
                      setError(
                        "Couldn’t load that image. Check the URL or try another file.",
                      )
                    }
                  />
                )}

                {pending ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 backdrop-blur-[1px]">
                    <span className="h-9 w-9 animate-spin rounded-full border-2 border-white/25 border-t-white" />
                    <p className="text-sm font-medium text-white">Uploading…</p>
                  </div>
                ) : null}

                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/70 via-black/25 to-transparent p-4 pt-12">
                  <div className="min-w-0 text-left">
                    {files.length ? (
                      <>
                        <p className="truncate text-sm font-medium text-white">
                          {files.length === 1
                            ? files[0]!.name
                            : `${files.length} items`}
                        </p>
                        <p className="mt-0.5 text-xs text-white/65">
                          {files.length === 1
                            ? `${kindOf(files[0]!) === "VIDEO" ? "Video" : "Photo"} · ${formatBytes(files[0]!.size)}`
                            : "Carousel · up to 10"}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm font-medium text-white">
                        Linked media
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => inputRef.current?.click()}
                      className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 disabled:opacity-40"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={clearMedia}
                      className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/25 disabled:opacity-40"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Details */}
          <div className="flex flex-col px-5 py-5 sm:px-6">
            <p className="z-glyph mb-1">Compose</p>
            <h3 className="font-display text-xl font-semibold tracking-[-0.03em]">
              {hasMedia ? "Add a caption" : "Add your media"}
            </h3>
            <p className="mt-1.5 text-sm text-[var(--z-muted)]">
              Share up to 10 photos or clips in one post.
            </p>

            <div className="mt-6 flex-1 space-y-5">
              {draftBanner ? (
                <p className="text-xs font-medium text-[var(--z-accent)]">
                  {draftBanner}
                </p>
              ) : null}
              <Field label="Caption" hint={`${caption.length}/2200 · use #tags`}>
                <Textarea
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={2200}
                  placeholder="What’s this about?"
                  className="min-h-[100px] resize-none"
                  disabled={pending}
                />
              </Field>
              <Field
                label="Alt text"
                hint="Describe the image for accessibility"
              >
                <Input
                  value={altText}
                  onChange={(e) => setAltText(e.target.value)}
                  maxLength={1000}
                  placeholder="Optional but recommended"
                  disabled={pending}
                />
              </Field>
              <Field label="Location" hint="Optional place name">
                <Input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  maxLength={120}
                  placeholder="Where was this?"
                  disabled={pending}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={asReel}
                  disabled={pending}
                  onChange={(e) => setAsReel(e.target.checked)}
                  className="h-4 w-4 accent-[var(--z-accent)]"
                />
                Share as Reel
              </label>
              {asReel ? (
                <>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={alsoOnFeed}
                      disabled={pending}
                      onChange={(e) => setAlsoOnFeed(e.target.checked)}
                      className="h-4 w-4 accent-[var(--z-accent)]"
                    />
                    Also post to Feed
                  </label>
                  <Field label="Audio title" hint="Optional original audio label">
                    <Input
                      value={audioTitle}
                      onChange={(e) => setAudioTitle(e.target.value)}
                      maxLength={200}
                      placeholder="Original audio"
                      disabled={pending}
                    />
                  </Field>
                </>
              ) : null}
              <Field label="Tag people" hint="Search and add chips">
                {tagChips.length ? (
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    {tagChips.map((u) => (
                      <button
                        key={u}
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          setTagChips((prev) => prev.filter((x) => x !== u))
                        }
                        className="rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-2.5 py-1 text-xs font-semibold"
                      >
                        @{u} ×
                      </button>
                    ))}
                  </div>
                ) : null}
                <Input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault();
                      if (tagsInput.trim()) addTagChip(tagsInput);
                    }
                  }}
                  placeholder="Search username"
                  disabled={pending}
                />
                {tagSuggestions.length ? (
                  <ul className="mt-1.5 overflow-hidden rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-surface)]">
                    {tagSuggestions.map((s) => (
                      <li key={s.username}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--z-hover)]"
                          onClick={() => addTagChip(s.username)}
                        >
                          <span className="font-semibold">@{s.username}</span>
                          {s.fullName ? (
                            <span className="text-[var(--z-muted)]">
                              {s.fullName}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Field>

              <div>
                <button
                  type="button"
                  disabled={pending || files.length > 0}
                  onClick={() => {
                    setShowUrl((v) => !v);
                    if (!showUrl) {
                      setMode("url");
                      setFiles([]);
                    } else {
                      setMode("upload");
                      setImageUrl("");
                    }
                  }}
                  className="text-xs font-semibold text-[var(--z-muted)] transition hover:text-[var(--z-accent)] disabled:opacity-40"
                >
                  {showUrl ? "Hide media URL" : "Use a media URL instead"}
                </button>
                {showUrl ? (
                  <div className="mt-3">
                    <Field
                      label="Media URL"
                      hint="Public https image or video link"
                    >
                      <Input
                        value={imageUrl}
                        onChange={(e) => {
                          setImageUrl(e.target.value);
                          setMode("url");
                          setFiles([]);
                        }}
                        type="url"
                        placeholder="https://…"
                        disabled={pending}
                      />
                    </Field>
                  </div>
                ) : null}
              </div>

              {error ? (
                <p className="rounded-[var(--z-radius-sm)] border border-[var(--z-danger)]/30 bg-[var(--z-danger-soft)] px-3 py-2 text-sm text-[var(--z-danger)]">
                  {error}
                </p>
              ) : null}
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 border-t border-[var(--z-border)] pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={!canSubmit}>
                Share post
              </Button>
            </div>
          </div>
        </div>
      </form>
    </Modal>
  );
}
