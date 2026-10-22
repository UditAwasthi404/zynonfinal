"use client";

import { useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { isVideoMedia } from "@/lib/media-kind";
import type { MediaKind } from "@/lib/types";
import { useUploadQueue } from "@/providers/upload-queue-provider";
import { CaptionComposer } from "@/components/create/caption-composer";
import { CreateWizardShell } from "@/components/create/create-wizard-shell";
import {
  ASPECTS,
  MediaEditStage,
  type MediaTag,
} from "@/components/create/media-edit-stage";
import { MediaStudio } from "@/components/create/media-studio";
import { PostPreviewCard } from "@/components/create/post-preview-card";
import { useAuth } from "@/providers/auth-provider";
import { MediaDropzone } from "@/components/create/media-dropzone";
import {
  MusicSearchPicker,
  trackLabel,
  type MusicTrack,
} from "@/components/create/music-search-picker";
import {
  formatBytes,
  prepareMediaFile,
} from "@/components/create/prepare-media";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input } from "@/components/ui/field";
import { InlineAlert } from "@/components/ui/inline-alert";
import {
  MusicIcon,
  PinIcon,
  StickerIcon,
  UsersIcon,
} from "@/components/ui/icons";

const ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;

const STEPS = [
  { id: "media", label: "Media" },
  { id: "edit", label: "Edit & tag" },
  { id: "details", label: "Details" },
  { id: "preview", label: "Preview" },
];

const STICKER_PRESETS = ["✨", "🔥", "💛", "🎬", "🎨", "📌"];

function kindOf(file: File): MediaKind {
  return file.type.startsWith("video/") ? "VIDEO" : "IMAGE";
}

export function NewPostModal({
  open,
  onClose,
  onQueued,
  defaultAsReel = false,
  presetAudio = null,
  remixOfId,
  autoResumeDraft = false,
}: {
  open: boolean;
  onClose: () => void;
  onQueued?: () => void;
  defaultAsReel?: boolean;
  /** "Use this audio": open as a reel with this sound preselected. */
  presetAudio?: { audioTitle: string; audioUrl: string | null } | null;
  /** Reel being remixed (credited as the original). */
  remixOfId?: string;
  /** Opened from /drafts: restore the saved draft without asking. */
  autoResumeDraft?: boolean;
}) {
  const { user } = useAuth();
  const t = useT();
  const presetTitle = presetAudio?.audioTitle ?? null;
  const presetUrl = presetAudio?.audioUrl ?? null;
  const transferredBlobs = useRef(new Set<string>());
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [altText, setAltText] = useState("");
  const [location, setLocation] = useState("");
  const [asReel, setAsReel] = useState(false);
  const [alsoOnFeed, setAlsoOnFeed] = useState(false);
  const [musicTrack, setMusicTrack] = useState<MusicTrack | null>(null);
  const [showMusic, setShowMusic] = useState(false);
  const [showCollab, setShowCollab] = useState(false);
  const [showStickers, setShowStickers] = useState(false);
  const [collabQuery, setCollabQuery] = useState("");
  const [collabHits, setCollabHits] = useState<
    { username: string; fullName: string | null }[]
  >([]);
  const [collabChips, setCollabChips] = useState<string[]>([]);
  const [mentionChips, setMentionChips] = useState<string[]>([]);
  const [stickerChips, setStickerChips] = useState<string[]>([]);
  const [customSticker, setCustomSticker] = useState("");
  const [photoTags, setPhotoTags] = useState<MediaTag[]>([]);
  const [aspect, setAspect] = useState<"original" | "1:1" | "4:5" | "16:9">(
    "original",
  );
  const [canvasDone, setCanvasDone] = useState(false);
  const [audience, setAudience] = useState<"public" | "followers">("public");
  /** datetime-local value ("" = post now). */
  const [scheduleAt, setScheduleAt] = useState("");
  const [draftBanner, setDraftBanner] = useState<string | null>(null);
  const [draftPrompt, setDraftPrompt] = useState<{
    caption: string | null;
    altText: string | null;
    mediaUrls: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [prepNote, setPrepNote] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const { enqueuePost } = useUploadQueue();
  const draftTimer = useRef<number | null>(null);
  const collabGen = useRef(0);

  const dirty =
    files.length > 0 ||
    Boolean(imageUrl.trim()) ||
    Boolean(caption.trim()) ||
    Boolean(altText.trim()) ||
    photoTags.length > 0 ||
    collabChips.length > 0 ||
    mentionChips.length > 0 ||
    stickerChips.length > 0;

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setMode("upload");
    setFiles([]);
    setPreviewUrl(null);
    setImageUrl("");
    setCaption("");
    setAltText("");
    setLocation("");
    setAsReel(defaultAsReel || Boolean(presetTitle));
    setAlsoOnFeed(false);
    if (presetTitle) {
      const [songTitle, ...rest] = presetTitle.split(" · ");
      setMusicTrack({
        id: `preset:${presetTitle}`,
        videoId: `preset:${presetTitle}`,
        title: songTitle,
        artist: rest.join(" · ") || "Original audio",
        thumbnailUrl: null,
        url: "",
        previewUrl: presetUrl,
        audioUrl: presetUrl,
      });
      setShowMusic(true);
    } else {
      setMusicTrack(null);
      setShowMusic(false);
    }
    setShowCollab(false);
    setShowStickers(false);
    setCollabQuery("");
    setCollabHits([]);
    setCollabChips([]);
    setMentionChips([]);
    setStickerChips([]);
    setCustomSticker("");
    setPhotoTags([]);
    setCanvasDone(false);
    setAspect("original");
    setAudience("public");
    setScheduleAt("");
    setDraftBanner(null);
    setDraftPrompt(null);
    setError(null);
    setFieldError(null);
    setPrepNote(null);
    setPreparing(false);

    void api
      .getDraft()
      .then((draft) => {
        if (!draft) return;
        const has =
          (draft.caption && draft.caption.length) ||
          (draft.altText && draft.altText.length) ||
          draft.mediaUrls.length;
        if (!has) return;
        if (autoResumeDraft) {
          setCaption(draft.caption ?? "");
          setAltText(draft.altText ?? "");
          if (draft.mediaUrls[0]) {
            setMode("url");
            setImageUrl(draft.mediaUrls[0]);
            setPreviewUrl(draft.mediaUrls[0]);
            setStep(2);
          }
          setDraftBanner(t("Draft restored — edits autosave."));
          return;
        }
        setDraftPrompt({
          caption: draft.caption,
          altText: draft.altText,
          mediaUrls: draft.mediaUrls,
        });
      })
      .catch(() => undefined);
  }, [open, defaultAsReel, presetTitle, presetUrl, autoResumeDraft]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const primary = files[0];
    if (!primary) return;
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

  useEffect(() => {
    if (!showCollab || collabQuery.trim().length < 1) {
      setCollabHits([]);
      return;
    }
    const gen = ++collabGen.current;
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(collabQuery.trim())
        .then((rows) => {
          if (gen !== collabGen.current) return;
          setCollabHits(
            rows.slice(0, 6).map((r) => ({
              username: r.username,
              fullName: r.fullName,
            })),
          );
        })
        .catch(() => {
          if (gen === collabGen.current) setCollabHits([]);
        });
    }, 280);
    return () => window.clearTimeout(t);
  }, [showCollab, collabQuery]);

  async function pickFiles(list: File[]) {
    setError(null);
    setFieldError(null);
    setPrepNote(null);
    setMode("upload");
    setImageUrl("");
    if (!list.length) {
      setFiles([]);
      setPreviewUrl(null);
      return;
    }
    const allowed = ACCEPT.split(",");
    const next: File[] = [];
    for (const raw of list.slice(0, 10)) {
      if (!allowed.includes(raw.type)) {
        setFieldError(
          t("Use images (JPEG/PNG/WebP/GIF) or videos (MP4/WebM/MOV)."),
        );
        return;
      }
      const max = kindOf(raw) === "VIDEO" ? MAX_VIDEO : MAX_IMAGE;
      if (raw.size > max) {
        setFieldError(
          kindOf(raw) === "VIDEO"
            ? t("Each video must be 50MB or smaller.")
            : t("Each image must be 8MB or smaller."),
        );
        return;
      }
      next.push(raw);
    }

    setPreparing(true);
    try {
      const prepared: File[] = [];
      let saved = 0;
      for (const f of next) {
        const result = await prepareMediaFile(f);
        prepared.push(result.file);
        if (result.compressed) {
          saved += result.originalBytes - result.resultBytes;
        }
      }
      setFiles(prepared);
      setPhotoTags([]);
      setCanvasDone(false);
      if (saved > 0) {
        setPrepNote(`Optimized locally — saved ${formatBytes(saved)}`);
      }
      setStep(1);
    } finally {
      setPreparing(false);
    }
  }

  function clearMedia() {
    if (previewUrl?.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
    setFiles([]);
    setImageUrl("");
    setPreviewUrl(null);
    setPrepNote(null);
    setPhotoTags([]);
    setError(null);
    setFieldError(null);
    setStep(0);
  }

  function validateStep(i: number): boolean {
    setFieldError(null);
    if (i === 0) {
      const has =
        mode === "upload" ? files.length > 0 : Boolean(imageUrl.trim());
      if (!has) {
        setFieldError(t("Add a photo or video to continue."));
        return false;
      }
    }
    if (i === 2 && caption.length > 2200) {
      setFieldError(t("Caption is too long."));
      return false;
    }
    return true;
  }

  const chosenRatio = ASPECTS.find((a) => a.id === aspect)?.ratio;

  function share() {
    setError(null);
    try {
      const taggedUsernames = [
        ...new Set([
          ...photoTags.map((t) => t.username),
          ...mentionChips,
        ]),
      ];
      const stickerSuffix = stickerChips.length
        ? `\n${stickerChips.join(" ")}`
        : "";
      const finalCaption = `${caption.trim()}${stickerSuffix}`.trim();
      const locationValue = location.trim() || undefined;
      const music = musicTrack ? trackLabel(musicTrack) : undefined;
      let scheduledIso: string | undefined;
      if (scheduleAt) {
        const when = new Date(scheduleAt);
        if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 60_000) {
          throw new ApiError("Pick a time at least a minute from now", 400);
        }
        scheduledIso = when.toISOString();
      }

      if (mode === "upload") {
        if (!files.length || !previewUrl) {
          throw new ApiError("Choose a photo or video to upload", 400);
        }
        transferredBlobs.current.add(previewUrl);
        enqueuePost({
          file: files[0],
          files,
          previewUrl,
          caption: finalCaption,
          altText,
          location: locationValue,
          taggedUsernames,
          isReel: asReel,
          alsoOnFeed: asReel ? alsoOnFeed : true,
          audioTitle: music,
          audioUrl: musicTrack?.audioUrl ?? musicTrack?.previewUrl ?? undefined,
          aspectRatio: chosenRatio,
          followersOnly: audience === "followers",
          collabUsernames: collabChips,
          remixOfId,
          scheduledAt: scheduledIso,
        });
        setFiles([]);
        setPreviewUrl(null);
      } else {
        const finalUrl = imageUrl.trim();
        if (!finalUrl) throw new ApiError("Enter a media URL", 400);
        enqueuePost({
          imageUrl: finalUrl,
          previewUrl: finalUrl,
          caption: finalCaption,
          altText,
          location: locationValue,
          taggedUsernames,
          isReel: asReel,
          alsoOnFeed: asReel ? alsoOnFeed : true,
          audioTitle: music,
          audioUrl: musicTrack?.audioUrl ?? musicTrack?.previewUrl ?? undefined,
          aspectRatio: chosenRatio,
          followersOnly: audience === "followers",
          collabUsernames: collabChips,
          scheduledAt: scheduledIso,
          remixOfId,
        });
      }
      onQueued?.();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not create post"));
    }
  }

  const preview =
    mode === "upload" ? previewUrl : imageUrl.trim() || null;
  const previewIsVideo =
    (files[0] && kindOf(files[0]) === "VIDEO") ||
    isVideoMedia(undefined, preview);
  const canShare =
    mode === "upload" ? files.length > 0 : Boolean(imageUrl.trim());
  const taggedAll = [
    ...new Set([...photoTags.map((t) => t.username), ...mentionChips]),
  ];

  return (
    <>
      <CreateWizardShell
        open={open}
        title={t("Create new post")}
        steps={STEPS.map((s) => ({ ...s, label: t(s.label) }))}
        stepIndex={step}
        dirty={dirty}
        wide={step === 2}
        onClose={onClose}
        onBack={step > 0 ? () => setStep((s) => s - 1) : undefined}
        onNext={() => {
          if (step < STEPS.length - 1) {
            if (!validateStep(step)) return;
            // First Next on Edit applies/skips canvas, then shows tag tools.
            if (step === 1 && !canvasDone) {
              setCanvasDone(true);
              return;
            }
            setStep((s) => s + 1);
            return;
          }
          if (!validateStep(0) || !canShare) return;
          share();
        }}
        nextLabel={step === STEPS.length - 1 ? (scheduleAt ? t("Schedule") : t("Share")) : t("Next")}
        nextDisabled={
          preparing || (step === 0 && !canShare && mode === "upload")
        }
        busy={preparing}
        footerExtra={
          prepNote ? (
            <p className="text-[11px] font-medium text-[var(--z-success)]">
              {prepNote}
            </p>
          ) : audience === "followers" ? (
            <p className="text-[11px] text-[var(--z-muted)]">Followers only</p>
          ) : null
        }
      >
        <div className="space-y-4 p-4 sm:p-5">
          {draftBanner ? (
            <InlineAlert
              tone="info"
              onDismiss={() => setDraftBanner(null)}
            >
              {draftBanner}
            </InlineAlert>
          ) : null}

          {step === 0 ? (
            <div className="space-y-4">
              {!preview ? (
                <MediaDropzone
                  accept={ACCEPT}
                  multiple
                  disabled={preparing}
                  onFiles={(f) => void pickFiles(f)}
                  hint={t("Drag photos or videos · up to 10 · 8MB images · 50MB video")}
                  className="min-h-[320px]"
                >
                  <span
                    className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--z-accent)] text-[var(--z-ink-fg)]"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-7 w-7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                    >
                      <path
                        strokeLinecap="round"
                        d="M12 16V4m0 0 4 4m-4-4-4 4M4 16.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5"
                      />
                    </svg>
                  </span>
                  <div>
                    <p className="text-[17px] font-bold tracking-[-0.03em]">
                      {t("Drag and drop photos or videos here")}
                    </p>
                    <p className="mt-1 text-[13px] text-[var(--z-muted)]">
                      {t("or select from your computer")}
                    </p>
                  </div>
                  <span
                    className="mt-1 inline-flex h-10 items-center rounded-[10px] px-5 text-[13px] font-bold text-[var(--z-bg)]"
                    style={{ background: "var(--z-create-grad)" }}
                  >
                    {t("Select from computer")}
                  </span>
                </MediaDropzone>
              ) : (
                <div className="relative overflow-hidden rounded-xl bg-[#0d0d0d]">
                  {previewIsVideo ? (
                    <video
                      src={preview}
                      className="mx-auto max-h-[48dvh] w-full object-contain"
                      controls
                      playsInline
                      muted
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt={t("Preview")}
                      className="mx-auto max-h-[48dvh] w-full object-contain"
                    />
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-10">
                    <p className="truncate text-[12px] text-white/90">
                      {files.length
                        ? files.length === 1
                          ? `${kindOf(files[0]!) === "VIDEO" ? "Video" : "Photo"} · ${formatBytes(files[0]!.size)}`
                          : `${files.length} items · carousel`
                        : t("Linked media")}
                    </p>
                    <button
                      type="button"
                      onClick={clearMedia}
                      className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white"
                    >
                      {t("Remove")}
                    </button>
                  </div>
                </div>
              )}

              <details className="text-[12px]">
                <summary className="cursor-pointer font-semibold text-[var(--z-muted)] hover:text-[var(--z-accent)]">
                  {t("Or use a media URL")}
                </summary>
                <div className="mt-2">
                  <Input
                    value={imageUrl}
                    onChange={(e) => {
                      setImageUrl(e.target.value);
                      setMode("url");
                      setFiles([]);
                      setPreviewUrl(e.target.value.trim() || null);
                    }}
                    type="url"
                    placeholder="https://…"
                    aria-describedby={
                      fieldError ? "post-field-error" : undefined
                    }
                  />
                </div>
              </details>
            </div>
          ) : null}

          {step === 1 && preview && files[0] && !canvasDone ? (
            <MediaStudio
              file={files[0]}
              onDone={(next) => {
                setFiles((prev) => [next, ...prev.slice(1)]);
                // Crop/filter already baked into the file.
                setAspect("original");
                setCanvasDone(true);
              }}
              onSkip={() => setCanvasDone(true)}
            />
          ) : null}

          {step === 1 && preview && canvasDone ? (
            <MediaEditStage
              previewUrl={preview}
              isVideo={previewIsVideo}
              aspect={aspect}
              onAspectChange={setAspect}
              tags={photoTags}
              onTagsChange={setPhotoTags}
            />
          ) : null}

          {step === 2 ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
              {preview ? (
                <div className="overflow-hidden rounded-xl bg-[#0d0d0d]">
                  {previewIsVideo ? (
                    <video
                      src={preview}
                      className="mx-auto max-h-[56dvh] w-full object-contain"
                      muted
                      playsInline
                      controls
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={preview}
                      alt=""
                      className="mx-auto max-h-[56dvh] w-full object-cover"
                    />
                  )}
                </div>
              ) : (
                <div className="flex min-h-[200px] items-center justify-center rounded-xl bg-[var(--z-surface-soft)] text-[13px] text-[var(--z-muted)]">
                  {t("No preview")}
                </div>
              )}

              <div className="space-y-4">
                <Field label={t("Caption")} hint={t("Use #tags · @ to mention")}>
                  <CaptionComposer
                    value={caption}
                    onChange={setCaption}
                    placeholder={t("Write a caption…")}
                    onMentionSelect={(u) => {
                      setMentionChips((prev) =>
                        prev.includes(u) ? prev : [...prev, u].slice(0, 20),
                      );
                    }}
                  />
                </Field>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["music", showMusic, setShowMusic, "Music", MusicIcon],
                      ["collab", showCollab, setShowCollab, "Collab", UsersIcon],
                      ["stickers", showStickers, setShowStickers, "Stickers", StickerIcon],
                    ] as const
                  ).map(([id, on, setOn, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setOn(!on)}
                      className={[
                        "rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors",
                        on
                          ? "text-[var(--z-bg)]"
                          : "border border-[var(--z-border)] text-[var(--z-muted)] hover:bg-[var(--z-hover)]",
                      ].join(" ")}
                      style={
                        on ? { background: "var(--z-create-grad)" } : undefined
                      }
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Icon size={14} aria-hidden />
                        {t(label)}
                      </span>
                    </button>
                  ))}
                </div>

                {showMusic ? (
                  <div className="rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-3">
                    <MusicSearchPicker
                      value={musicTrack}
                      onChange={setMusicTrack}
                    />
                  </div>
                ) : null}

                {showCollab ? (
                  <div className="space-y-2 rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-3">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--z-muted)]">
                      {t("Invite collaborators")}
                    </p>
                    <p className="text-[12px] leading-snug text-[var(--z-muted)]">
                      {t("When they accept, the post shows on both profiles and reaches both audiences. Up to 5.")}
                    </p>
                    <Input
                      value={collabQuery}
                      onChange={(e) => setCollabQuery(e.target.value)}
                      placeholder={t("Search people…")}
                    />
                    {collabHits.length ? (
                      <ul className="max-h-36 overflow-auto rounded-lg border border-[var(--z-border)] bg-[var(--z-surface)] py-1">
                        {collabHits.map((h) => (
                          <li key={h.username}>
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-[var(--z-hover)]"
                              onClick={() => {
                                setCollabChips((prev) =>
                                  prev.includes(h.username)
                                    ? prev
                                    : [...prev, h.username].slice(0, 5),
                                );
                                setCollabQuery("");
                                setCollabHits([]);
                              }}
                            >
                              <span
                                className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-[var(--z-bg)]"
                                style={{ background: "var(--z-create-grad)" }}
                              >
                                {h.username.slice(0, 1).toUpperCase()}
                              </span>
                              <span>
                                <span className="font-semibold">
                                  @{h.username}
                                </span>
                                {h.fullName ? (
                                  <span className="ml-2 text-[var(--z-muted)]">
                                    {h.fullName}
                                  </span>
                                ) : null}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {collabChips.length ? (
                      <div className="flex flex-wrap gap-1.5">
                        {collabChips.map((u) => (
                          <button
                            key={u}
                            type="button"
                            onClick={() =>
                              setCollabChips((prev) =>
                                prev.filter((x) => x !== u),
                              )
                            }
                            className="rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-2.5 py-1 text-[11px] font-semibold"
                          >
                            @{u} ×
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {showStickers ? (
                  <div className="space-y-2 rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-3">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--z-muted)]">
                      {t("Stickers")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {STICKER_PRESETS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() =>
                            setStickerChips((prev) =>
                              prev.includes(s)
                                ? prev
                                : [...prev, s].slice(0, 12),
                            )
                          }
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] text-[16px] hover:bg-[var(--z-hover)]"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={customSticker}
                        onChange={(e) => setCustomSticker(e.target.value)}
                        maxLength={40}
                        placeholder={t("Custom sticker text")}
                      />
                      <button
                        type="button"
                        className="shrink-0 rounded-full px-3 text-[12px] font-bold text-[var(--z-bg)]"
                        style={{ background: "var(--z-create-grad)" }}
                        onClick={() => {
                          const v = customSticker.trim();
                          if (!v) return;
                          setStickerChips((prev) =>
                            prev.includes(v)
                              ? prev
                              : [...prev, v].slice(0, 12),
                          );
                          setCustomSticker("");
                        }}
                      >
                        {t("Add")}
                      </button>
                    </div>
                    {stickerChips.length ? (
                      <div className="flex flex-wrap gap-1.5">
                        {stickerChips.map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() =>
                              setStickerChips((prev) =>
                                prev.filter((x) => x !== s),
                              )
                            }
                            className="rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-2.5 py-1 text-[12px]"
                          >
                            {s} ×
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <Field label={t("Add location")}>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--z-muted)]"
                      aria-hidden
                    >
                      <PinIcon size={16} />
                    </span>
                    <Input
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      maxLength={120}
                      placeholder={t("Where was this?")}
                      className="!pl-9"
                    />
                  </div>
                </Field>

                <Field label={t("Alt text")} hint={t("Describe the visual for screen readers")}>
                  <Input
                    id="post-alt-text"
                    value={altText}
                    onChange={(e) => setAltText(e.target.value)}
                    maxLength={1000}
                    placeholder={t("Recommended for photos")}
                    onBlur={() => {
                      if (preview && !previewIsVideo && !altText.trim()) {
                        setFieldError(
                          t("Consider adding alt text so more people can understand this photo."),
                        );
                      }
                    }}
                  />
                </Field>

                <div>
                  <p className="mb-1.5 text-[12px] font-semibold text-[var(--z-muted)]">
                    {t("Audience")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ["public", "Public"],
                        ["followers", "Followers only"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setAudience(id)}
                        className={[
                          "rounded-full px-3.5 py-1.5 text-[12px] font-semibold",
                          audience === id
                            ? "bg-[var(--z-accent)] text-[var(--z-ink-fg)]"
                            : "bg-[var(--z-surface-soft)] text-[var(--z-muted)]",
                        ].join(" ")}
                        aria-pressed={audience === id}
                      >
                        {t(label)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[12px] font-semibold text-[var(--z-muted)]">
                    {t("When")}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setScheduleAt("")}
                      aria-pressed={!scheduleAt}
                      className={[
                        "rounded-full px-3.5 py-1.5 text-[12px] font-semibold",
                        !scheduleAt ? "bg-[var(--z-accent)] text-[var(--z-ink-fg)]" : "bg-[var(--z-surface-soft)] text-[var(--z-muted)]",
                      ].join(" ")}
                    >
                      {t("Post now")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={Boolean(scheduleAt)}
                      onClick={() => {
                        if (scheduleAt) return;
                        const d = new Date(Date.now() + 60 * 60_000);
                        d.setMinutes(0, 0, 0);
                        d.setHours(d.getHours() + 1);
                        const pad = (n: number) => String(n).padStart(2, "0");
                        setScheduleAt(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`);
                      }}
                      className={[
                        "rounded-full px-3.5 py-1.5 text-[12px] font-semibold",
                        scheduleAt ? "bg-[var(--z-accent)] text-[var(--z-ink-fg)]" : "bg-[var(--z-surface-soft)] text-[var(--z-muted)]",
                      ].join(" ")}
                    >
                      {t("Schedule")}
                    </button>
                    {scheduleAt ? (
                      <input
                        type="datetime-local"
                        value={scheduleAt}
                        onChange={(e) => setScheduleAt(e.target.value)}
                        aria-label={t("Publish at")}
                        className="h-9 rounded-full bg-[var(--z-surface-soft)] px-3 text-[13px] outline-none focus:ring-2 focus:ring-[var(--z-accent)]"
                      />
                    ) : null}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 text-[14px]">
                  <input
                    type="checkbox"
                    checked={asReel}
                    onChange={(e) => setAsReel(e.target.checked)}
                    className="h-4 w-4 accent-[var(--z-accent)]"
                  />
                  {t("Share as Reel")}
                </label>
                {asReel ? (
                  <label className="flex items-center gap-2.5 text-[14px]">
                    <input
                      type="checkbox"
                      checked={alsoOnFeed}
                      onChange={(e) => setAlsoOnFeed(e.target.checked)}
                      className="h-4 w-4 accent-[var(--z-accent)]"
                    />
                    {t("Also post to Feed")}
                  </label>
                ) : null}

                {(photoTags.length > 0 || mentionChips.length > 0) && (
                  <p className="text-[11px] text-[var(--z-muted)]">
                    Tags:{" "}
                    {[
                      ...photoTags.map((t) => `@${t.username}`),
                      ...mentionChips.map((u) => `@${u}`),
                    ]
                      .filter((v, i, a) => a.indexOf(v) === i)
                      .join(", ")}
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {step === 3 && preview ? (
            <PostPreviewCard
              username={user?.username ?? "you"}
              avatarUrl={user?.avatarUrl ?? null}
              previewUrl={preview}
              isVideo={Boolean(previewIsVideo)}
              ratio={chosenRatio}
              caption={`${caption.trim()}${stickerChips.length ? `\n${stickerChips.join(" ")}` : ""}`}
              location={location}
              musicLabel={musicTrack ? trackLabel(musicTrack) : null}
              tagged={taggedAll}
              collaborators={collabChips}
              altText={altText}
              isReel={asReel}
              slideCount={mode === "upload" ? files.length : 1}
              onEditAlt={() => {
                setStep(2);
                window.setTimeout(() => document.getElementById("post-alt-text")?.focus(), 60);
              }}
            />
          ) : null}

          {fieldError ? (
            <InlineAlert
              id="post-field-error"
              tone="warning"
              title={t("Check this")}
              onDismiss={() => setFieldError(null)}
            >
              {fieldError}
            </InlineAlert>
          ) : null}
          {error ? (
            <InlineAlert
              tone="error"
              title={t("Couldn’t share")}
              onDismiss={() => setError(null)}
            >
              {error}
            </InlineAlert>
          ) : null}
        </div>
      </CreateWizardShell>

      <ConfirmDialog
        open={Boolean(draftPrompt)}
        title={t("Resume saved draft?")}
        description={t("You have a draft with unsaved caption or media. Continue where you left off?")}
        confirmLabel={t("Resume")}
        cancelLabel={t("Start fresh")}
        tone="default"
        onCancel={() => setDraftPrompt(null)}
        onConfirm={() => {
          if (!draftPrompt) return;
          setCaption(draftPrompt.caption ?? "");
          setAltText(draftPrompt.altText ?? "");
          if (draftPrompt.mediaUrls[0]) {
            setMode("url");
            setImageUrl(draftPrompt.mediaUrls[0]);
            setPreviewUrl(draftPrompt.mediaUrls[0]);
            setStep(2);
          }
          setDraftBanner(t("Draft restored — edits autosave."));
          setDraftPrompt(null);
        }}
      />
    </>
  );
}
