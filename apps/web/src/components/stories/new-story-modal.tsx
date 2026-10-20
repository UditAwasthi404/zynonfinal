"use client";

import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { CloseFriendList, StorySticker } from "@/lib/types";
import { CaptionComposer } from "@/components/create/caption-composer";
import { CreateWizardShell } from "@/components/create/create-wizard-shell";
import { MediaDropzone } from "@/components/create/media-dropzone";
import {
  MusicSearchPicker,
  trackLabel,
  type MusicTrack,
} from "@/components/create/music-search-picker";
import { MediaStudio } from "@/components/create/media-studio";
import {
  formatBytes,
  prepareMediaFile,
} from "@/components/create/prepare-media";
import { Field, Input } from "@/components/ui/field";
import { InlineAlert } from "@/components/ui/inline-alert";
import { MusicIcon, StarIcon } from "@/components/ui/icons";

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

const STEPS = [
  { id: "media", label: "Media" },
  { id: "edit", label: "Edit" },
  { id: "details", label: "Details" },
  { id: "share", label: "Share" },
];

export function NewStoryModal({
  open,
  onClose,
  onCreated,
  addYoursSeed = null,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  /** Responding to an "Add Yours" chain from the story viewer. */
  addYoursSeed?: { rootId: string; prompt: string } | null;
}) {
  const [step, setStep] = useState(0);
  const t = useT();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [closeFriendsOnly, setCloseFriendsOnly] = useState(false);
  const [lists, setLists] = useState<CloseFriendList[]>([]);
  const [listId, setListId] = useState("");
  const [ttlHours, setTtlHours] = useState(24);
  const [stickerText, setStickerText] = useState("");
  const [mention, setMention] = useState("");
  const [pollQ, setPollQ] = useState("");
  const [pollA, setPollA] = useState("");
  const [pollB, setPollB] = useState("");
  const [addYoursPrompt, setAddYoursPrompt] = useState("");
  const [showMusic, setShowMusic] = useState(false);
  const [musicTrack, setMusicTrack] = useState<MusicTrack | null>(null);
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [prepNote, setPrepNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [canvasDone, setCanvasDone] = useState(false);

  const dirty =
    Boolean(file) ||
    Boolean(caption.trim()) ||
    Boolean(stickerText) ||
    Boolean(musicTrack);

  useEffect(() => {
    if (!open) {
      reset();
      return;
    }
    setStep(0);
    void api
      .listCloseFriendLists()
      .then((rows) => {
        setLists(rows);
        setListId(rows[0]?.id ?? "");
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function reset() {
    setStep(0);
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
    setAddYoursPrompt("");
    setShowMusic(false);
    setMusicTrack(null);
    setBusy(false);
    setPreparing(false);
    setPrepNote(null);
    setError(null);
    setFieldError(null);
    setUploadPct(null);
    setCanvasDone(false);
  }

  async function pickFile(f: File | null) {
    setError(null);
    setFieldError(null);
    setPrepNote(null);
    if (preview) URL.revokeObjectURL(preview);
    if (!f) {
      setFile(null);
      setPreview(null);
      return;
    }
    if (!ACCEPT.split(",").includes(f.type)) {
      setFieldError(t("Use an image (JPEG/PNG/WebP/GIF) or video (MP4/WebM/MOV)."));
      setFile(null);
      setPreview(null);
      return;
    }
    const isVideo = f.type.startsWith("video/");
    const max = isVideo ? MAX_VIDEO : MAX_IMAGE;
    if (f.size > max) {
      setFieldError(
        isVideo
          ? t("Video must be 50MB or smaller.")
          : t("Image must be 8MB or smaller."),
      );
      setFile(null);
      setPreview(null);
      return;
    }

    setPreparing(true);
    try {
      const result = await prepareMediaFile(f);
      if (preview) URL.revokeObjectURL(preview);
      setFile(result.file);
      setPreview(URL.createObjectURL(result.file));
      setCanvasDone(false);
      if (result.compressed) {
        setPrepNote(
          `${t("Optimized")} — ${formatBytes(result.originalBytes)} → ${formatBytes(result.resultBytes)}`,
        );
      }
      setStep(1);
    } finally {
      setPreparing(false);
    }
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
    if (addYoursSeed) {
      stickers.push({
        type: "add_yours",
        prompt: addYoursSeed.prompt,
        rootId: addYoursSeed.rootId,
      });
    } else if (addYoursPrompt.trim()) {
      stickers.push({ type: "add_yours", prompt: addYoursPrompt.trim().slice(0, 80) });
    }
    return stickers;
  }

  function validate(i: number) {
    setFieldError(null);
    if (i === 0 && !file) {
      setFieldError(t("Add a photo or video to continue."));
      return false;
    }
    return true;
  }

  function share() {
    if (!file) return;
    setBusy(true);
    setError(null);
    setUploadPct(8);
    const tick = window.setInterval(() => {
      setUploadPct((p) => {
        if (p == null || p >= 90) return p;
        return p + 7;
      });
    }, 280);
    const stickers = buildStickers();
    void api
      .createStory({
        file,
        caption: caption.trim() || undefined,
        closeFriendsOnly,
        closeFriendsListId: closeFriendsOnly && listId ? listId : undefined,
        ttlHours,
        stickers: stickers.length ? stickers : undefined,
        audioTitle: musicTrack ? trackLabel(musicTrack) : undefined,
        audioUrl: musicTrack?.audioUrl ?? musicTrack?.previewUrl ?? undefined,
      })
      .then(() => {
        setUploadPct(100);
        reset();
        onCreated();
      })
      .catch((err) => {
        setError(
          err instanceof ApiError ? err.message : t("Could not share story"),
        );
        setUploadPct(null);
      })
      .finally(() => {
        window.clearInterval(tick);
        setBusy(false);
      });
  }

  const isVideo = Boolean(file?.type.startsWith("video/"));

  return (
    <CreateWizardShell
      open={open}
      title={addYoursSeed ? t("Add yours") : t("Create new story")}
      steps={STEPS.map((s) => ({ ...s, label: t(s.label) }))}
      stepIndex={step}
      dirty={dirty}
      onClose={() => {
        reset();
        onClose();
      }}
      onBack={step > 0 ? () => setStep((s) => s - 1) : undefined}
      onNext={() => {
        if (step < STEPS.length - 1) {
          if (!validate(step)) return;
          if (step === 1 && !canvasDone) {
            setCanvasDone(true);
            return;
          }
          setStep((s) => s + 1);
          return;
        }
        if (!validate(0) || !file) return;
        share();
      }}
      nextLabel={
        step === STEPS.length - 1
          ? busy
            ? t("Sharing…")
            : t("Share to story")
          : t("Next")
      }
      nextDisabled={preparing || busy || (step === 0 && !file)}
      busy={preparing || busy}
      footerExtra={
        uploadPct != null ? (
          <div className="w-full max-w-[200px]">
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--z-surface-soft)]">
              <div
                className="h-full rounded-full transition-[width] duration-200"
                style={{
                  width: `${uploadPct}%`,
                  background: "var(--z-create-grad)",
                }}
              />
            </div>
            <p className="mt-1 text-[10px] font-semibold text-[var(--z-muted)]">
              {t("Uploading {n}%", { n: uploadPct })}
            </p>
          </div>
        ) : prepNote ? (
          <p className="text-[11px] text-[var(--z-success)]">{prepNote}</p>
        ) : null
      }
    >
      <div className="space-y-4 p-4 sm:p-5">
        {step === 0 ? (
          !preview ? (
            <MediaDropzone
              accept={ACCEPT}
              disabled={preparing}
              onFiles={(files) => void pickFile(files[0] ?? null)}
              className="min-h-[280px]"
              hint={t("Stories · images 8MB · video 50MB")}
            >
              <span
                className="flex h-14 w-14 items-center justify-center rounded-2xl text-[var(--z-bg)]"
                style={{ background: "var(--z-create-grad)" }}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-6 w-6"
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
                <p className="text-[16px] font-bold tracking-[-0.02em]">
                  {t("Drag and drop photos or videos here")}
                </p>
                <p className="mt-1 text-[13px] text-[var(--z-muted)]">
                  {t("or select from your computer")}
                </p>
              </div>
            </MediaDropzone>
          ) : (
            <div className="relative mx-auto aspect-[9/16] max-h-[min(60dvh,480px)] max-w-full overflow-hidden rounded-xl bg-black">
              {isVideo ? (
                <video
                  src={preview}
                  className="absolute inset-0 h-full w-full object-cover"
                  controls
                  playsInline
                  muted
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={preview}
                  alt={t("Story preview")}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/70 to-transparent px-3 pb-3 pt-10">
                <p className="text-[12px] text-white/85">
                  {isVideo ? t("Video") : t("Photo")}
                  {file ? ` · ${formatBytes(file.size)}` : ""}
                </p>
                <button
                  type="button"
                  onClick={() => void pickFile(null)}
                  className="rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white"
                >
                  {t("Remove")}
                </button>
              </div>
            </div>
          )
        ) : null}

        {step === 1 && file && !canvasDone ? (
          <MediaStudio
            file={file}
            storyAspect
            onDone={(next) => {
              if (preview) URL.revokeObjectURL(preview);
              setFile(next);
              setPreview(URL.createObjectURL(next));
              setCanvasDone(true);
            }}
            onSkip={() => setCanvasDone(true)}
          />
        ) : null}

        {step === 1 && canvasDone ? (
          <div className="rounded-[12px] border border-[var(--z-border)] bg-[var(--z-surface)] p-4 text-[13px] text-[var(--z-muted)]">
            <p className="font-semibold text-[var(--z-text)]">{t("Looking good")}</p>
            <p className="mt-1">
              {t("Tap Next to add caption, music, stickers, and audience.")}
            </p>
            {preview ? (
              <div className="mt-3 overflow-hidden rounded-xl bg-black">
                {isVideo ? (
                  <video
                    src={preview}
                    className="mx-auto max-h-[40dvh] w-full object-contain"
                    muted
                    playsInline
                    controls
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={preview}
                    alt=""
                    className="mx-auto max-h-[40dvh] w-full object-contain"
                  />
                )}
              </div>
            ) : null}
            <button
              type="button"
              className="mt-3 text-[12px] font-semibold text-[var(--z-text)] underline"
              onClick={() => setCanvasDone(false)}
            >
              {t("Edit again")}
            </button>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <Field label={t("Caption")}>
              <CaptionComposer
                value={caption}
                onChange={setCaption}
                maxLength={2200}
                placeholder={t("Add a caption…")}
                onMentionSelect={(u) => setMention(u)}
              />
            </Field>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowMusic((v) => !v)}
                className={[
                  "rounded-full px-3.5 py-1.5 text-[12px] font-semibold",
                  showMusic
                    ? "text-[var(--z-bg)]"
                    : "border border-[var(--z-border)] text-[var(--z-muted)]",
                ].join(" ")}
                style={
                  showMusic ? { background: "var(--z-create-grad)" } : undefined
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <MusicIcon size={14} aria-hidden />
                  Music
                </span>
              </button>
            </div>

            {showMusic ? (
              <div className="rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-3">
                <MusicSearchPicker
                  value={musicTrack}
                  onChange={setMusicTrack}
                />
              </div>
            ) : null}

            <div>
              <p className="mb-1.5 text-[12px] font-semibold text-[var(--z-muted)]">
                {t("Expires in")}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TTL_OPTIONS.map((o) => (
                  <button
                    key={o.hours}
                    type="button"
                    onClick={() => setTtlHours(o.hours)}
                    className={[
                      "rounded-full px-3 py-1 text-[12px] font-semibold",
                      ttlHours === o.hours
                        ? "text-[var(--z-bg)]"
                        : "border border-[var(--z-border)] text-[var(--z-muted)]",
                    ].join(" ")}
                    style={
                      ttlHours === o.hours
                        ? { background: "var(--z-create-grad)" }
                        : undefined
                    }
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--z-muted)]">
                {t("Stickers")}
              </p>
              <Input
                value={stickerText}
                onChange={(e) => setStickerText(e.target.value)}
                placeholder={t("Text sticker")}
              />
              <Input
                value={mention}
                onChange={(e) => setMention(e.target.value)}
                placeholder="@mention"
              />
              <Input
                value={pollQ}
                onChange={(e) => setPollQ(e.target.value)}
                placeholder={t("Poll question")}
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  value={pollA}
                  onChange={(e) => setPollA(e.target.value)}
                  placeholder={t("Option A")}
                />
                <Input
                  value={pollB}
                  onChange={(e) => setPollB(e.target.value)}
                  placeholder={t("Option B")}
                />
              </div>
              {addYoursSeed ? (
                <div className="z-addyours-seed rounded-xl border border-[var(--z-border)] bg-[var(--z-surface)] px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[var(--z-muted)]">
                    {t("Add Yours · joining chain")}
                  </p>
                  <p className="mt-0.5 text-[14px] font-semibold">{addYoursSeed.prompt}</p>
                </div>
              ) : (
                <Input
                  value={addYoursPrompt}
                  onChange={(e) => setAddYoursPrompt(e.target.value.slice(0, 80))}
                  placeholder={t("Add Yours prompt (e.g. Show your desk setup)")}
                  aria-label={t("Add Yours prompt")}
                />
              )}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <fieldset className="rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-4">
              <legend className="px-1 text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--z-muted)]">
                {t("Audience")}
              </legend>
              <div className="mt-1 space-y-2">
                {[
                  { cf: false, label: "Your story", hint: "Followers who can view" },
                  { cf: true, label: "Close Friends", hint: "Only people on a list" },
                ].map((opt) => {
                  const on = closeFriendsOnly === opt.cf;
                  return (
                    <label
                      key={String(opt.cf)}
                      className={[
                        "z-press flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition",
                        on
                          ? "border-[var(--z-text)]"
                          : "border-[var(--z-border)] hover:border-[var(--z-muted)]",
                      ].join(" ")}
                    >
                      <input
                        type="radio"
                        name="story-audience"
                        checked={on}
                        onChange={() => setCloseFriendsOnly(opt.cf)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[14px]"
                        style={
                          opt.cf
                            ? { background: "#0b7a2e", color: "#fff" }
                            : { background: "var(--z-surface-2, var(--z-border))" }
                        }
                      >
                        {opt.cf ? (
                          <StarIcon size={14} filled aria-hidden />
                        ) : (
                          <span
                            className="h-3.5 w-3.5 rounded-full border-2 border-current"
                            aria-hidden
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-semibold">{t(opt.label)}</span>
                        <span className="block text-[12px] text-[var(--z-muted)]">{t(opt.hint)}</span>
                      </span>
                      <span
                        aria-hidden
                        className={[
                          "h-5 w-5 shrink-0 rounded-full border-2 transition",
                          on
                            ? "border-[var(--z-text)] bg-[var(--z-text)] shadow-[inset_0_0_0_3px_var(--z-bg)]"
                            : "border-[var(--z-border)]",
                        ].join(" ")}
                      />
                    </label>
                  );
                })}
              </div>
              {closeFriendsOnly ? (
                <div className="z-fade-in mt-3 space-y-2">
                  {lists.length > 1 ? (
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("Close Friends list")}>
                      {lists.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          role="radio"
                          aria-checked={listId === l.id}
                          onClick={() => setListId(l.id)}
                          className={[
                            "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                            listId === l.id
                              ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                              : "border border-[var(--z-border)] text-[var(--z-muted)]",
                          ].join(" ")}
                        >
                          {l.name} <span className="tabular-nums opacity-70">{l.membersCount}</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {(() => {
                    const sel = lists.find((l) => l.id === listId);
                    const count = sel?.membersCount ?? 0;
                    return (
                      <p className="text-[12px] text-[var(--z-muted)]">
                        {count === 0
                          ? t("This list is empty, so nobody else will see this story. ")
                          : `${t(count === 1 ? "{n} person will see this." : "{n} people will see this.", { n: count })} `}
                        <a
                          href="/settings/close-friends"
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-[var(--z-text)] underline-offset-2 hover:underline"
                        >
                          {t("Edit list")}
                        </a>
                      </p>
                    );
                  })()}
                </div>
              ) : null}
            </fieldset>

            <div className="rounded-xl border border-[var(--z-border)] bg-[var(--z-bg)] p-4 text-[13px] text-[var(--z-muted)]">
              <p className="font-semibold text-[var(--z-text)]">{t("Ready to share")}</p>
              <p className="mt-1 inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">
                <span>
                  {t("Expires in {n}h", { n: ttlHours })} ·{" "}
                  {closeFriendsOnly ? t("Close Friends") : t("Followers who can view")}
                  {caption.trim() ? ` · ${t("caption on")}` : ""}
                </span>
                {musicTrack ? (
                  <span className="inline-flex items-center gap-1">
                    · <MusicIcon size={12} aria-hidden />
                    {trackLabel(musicTrack)}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
        ) : null}

        {fieldError ? (
          <InlineAlert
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
  );
}
