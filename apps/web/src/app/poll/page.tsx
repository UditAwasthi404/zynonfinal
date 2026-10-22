"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { toast } from "@/components/ui/toaster";
import { Toggle } from "@/components/settings/toggle";
import { Input, Textarea } from "@/components/ui/field";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/providers/auth-provider";
import { useUploadQueue } from "@/providers/upload-queue-provider";
import { ChartIcon, CloseIcon, ImageIcon } from "@/components/ui/icons";

const THEMES = [
  ["#6d28d9", "#db2777"],
  ["#0ea5e9", "#22c55e"],
  ["#f97316", "#e11d48"],
  ["#111827", "#4b5563"],
  ["#14b8a6", "#6366f1"],
] as const;

const DURATIONS: { h: number; label: string }[] = [
  { h: 1, label: "1 hour" },
  { h: 6, label: "6 hours" },
  { h: 24, label: "1 day" },
  { h: 72, label: "3 days" },
  { h: 168, label: "7 days" },
];

const SIZE = 1080;

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Renders the poll's cover card (question on a gradient, or over a photo). */
async function renderCard(
  canvas: HTMLCanvasElement,
  question: string,
  theme: readonly [string, string],
  photo: HTMLImageElement | null,
  label: string,
) {
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  if (photo) {
    const s = Math.max(SIZE / photo.naturalWidth, SIZE / photo.naturalHeight);
    const w = photo.naturalWidth * s;
    const h = photo.naturalHeight * s;
    ctx.drawImage(photo, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
    const g = ctx.createLinearGradient(0, SIZE * 0.35, 0, SIZE);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.75)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
  } else {
    const g = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    g.addColorStop(0, theme[0]);
    g.addColorStop(1, theme[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.beginPath();
    ctx.arc(SIZE * 0.85, SIZE * 0.15, 260, 0, Math.PI * 2);
    ctx.arc(SIZE * 0.1, SIZE * 0.95, 200, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  const q = question.trim() || "…";
  let size = 92;
  let lines: string[] = [];
  do {
    ctx.font = `700 ${size}px "DM Sans", system-ui, sans-serif`;
    lines = wrapLines(ctx, q, SIZE - 160);
    size -= 6;
  } while (lines.length * size * 1.2 > SIZE * 0.55 && size > 40);
  const lh = (size + 6) * 1.2;
  const blockH = lines.length * lh;
  const top = photo ? SIZE - 110 - blockH : (SIZE - blockH) / 2 + lh * 0.8;
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 12;
  lines.forEach((l, i) => ctx.fillText(l, 80, top + i * lh));
  ctx.shadowBlur = 0;
  ctx.font = `600 38px "DM Sans", system-ui, sans-serif`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillText(label, 80, photo ? top - lh : 120);
}

export default function NewPollPage() {
  const t = useT();
  const router = useRouter();
  const { user, loading } = useAuth();
  const { enqueuePost } = useUploadQueue();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [duration, setDuration] = useState(24);
  const [theme, setTheme] = useState(0);
  const [caption, setCaption] = useState("");
  const [followersOnly, setFollowersOnly] = useState(false);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && !user) router.replace("/login?next=/poll");
  }, [loading, user, router]);

  const label = t("Poll");
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const id = window.setTimeout(() => {
      void renderCard(c, question, THEMES[theme], photo, label).then(() =>
        setPreview(c.toDataURL("image/jpeg", 0.7)),
      );
    }, 120);
    return () => window.clearTimeout(id);
  }, [question, theme, photo, label]);

  const clean = options.map((o) => o.trim());
  const filled = clean.filter(Boolean);
  const dupes = new Set(filled.map((o) => o.toLowerCase())).size !== filled.length;
  const error = useMemo(() => {
    if (!question.trim()) return t("Ask a question");
    if (filled.length < 2) return t("Add at least two options");
    if (dupes) return t("Options must be different");
    return null;
  }, [question, filled.length, dupes, t]);

  if (loading || !user) return <LoadingScreen />;

  const pickPhoto = (f: File | undefined) => {
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => setPhoto(img);
    img.src = url;
  };

  const submit = async () => {
    if (error) return;
    const c = canvasRef.current!;
    await renderCard(c, question, THEMES[theme], photo, label);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.9));
    if (!blob) return toast.error(t("Couldn’t create the poll image"));
    const file = new File([blob], `poll-${Date.now()}.jpg`, { type: "image/jpeg" });
    enqueuePost({
      file,
      files: [file],
      previewUrl: URL.createObjectURL(blob),
      caption: caption.trim() || undefined,
      altText: `${t("Poll")}: ${question.trim()}`,
      aspectRatio: 1,
      followersOnly,
      poll: { question: question.trim(), options: filled, durationHours: duration },
    });
    toast.success(t("Posting your poll…"));
    router.push("/");
  };

  return (
    <AppShell>
      <main className="z-main z-enter mx-auto max-w-xl">
        <header className="mb-5">
          <h1 className="z-page-title inline-flex items-center gap-2">
            <ChartIcon size={22} aria-hidden />
            {t("New poll")}
          </h1>
          <p className="z-page-sub">{t("Ask your followers anything. Results update live as people vote.")}</p>
        </header>

        <div className="grid gap-5">
          <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-[18px] shadow-[var(--z-shadow-soft)]">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt={t("Poll preview")} className="aspect-square w-full object-cover" />
            ) : (
              <div className="aspect-square w-full bg-[var(--z-surface-soft)]" />
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {THEMES.map((th, i) => (
              <button
                key={i}
                type="button"
                aria-label={t("Theme {n}", { n: i + 1 })}
                aria-pressed={!photo && theme === i}
                onClick={() => {
                  setPhoto(null);
                  setTheme(i);
                }}
                className={`h-8 w-8 rounded-full ring-offset-2 ring-offset-[var(--z-bg)] ${!photo && theme === i ? "ring-2 ring-[var(--z-text)]" : ""}`}
                style={{ background: `linear-gradient(135deg, ${th[0]}, ${th[1]})` }}
              />
            ))}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={`inline-flex items-center gap-1.5 rounded-full border border-[var(--z-border)] px-3 py-1.5 text-sm font-semibold ${photo ? "bg-[var(--z-text)] text-[var(--z-bg)]" : "text-[var(--z-text)]"}`}
            >
              <ImageIcon size={16} aria-hidden />
              {photo ? t("Change photo") : t("Use a photo")}
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pickPhoto(e.target.files?.[0])} />
          </div>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[var(--z-text)]">{t("Question")}</span>
            <Input
              maxLength={140}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t("e.g. Chai or coffee?")}
              data-testid="poll-question"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-sm font-semibold text-[var(--z-text)]">{t("Options")}</span>
            <div className="space-y-2">
              {options.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    className="min-w-0 flex-1"
                    maxLength={40}
                    value={o}
                    onChange={(e) => setOptions((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                    placeholder={t("Option {n}", { n: i + 1 })}
                    data-testid={`poll-option-${i}`}
                  />
                  {options.length > 2 ? (
                    <button
                      type="button"
                      aria-label={t("Remove option")}
                      className="z-icon-btn"
                      onClick={() => setOptions((prev) => prev.filter((_, j) => j !== i))}
                    >
                      <CloseIcon size={16} aria-hidden />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
            {options.length < 4 ? (
              <button
                type="button"
                className="mt-2 text-sm font-semibold text-[var(--z-accent-text)]"
                onClick={() => setOptions((prev) => [...prev, ""])}
              >
                + {t("Add option")}
              </button>
            ) : null}
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-semibold text-[var(--z-text)]">{t("Poll length")}</span>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d.h}
                  type="button"
                  aria-pressed={duration === d.h}
                  onClick={() => setDuration(d.h)}
                  className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${duration === d.h ? "bg-[var(--z-text)] text-[var(--z-bg)]" : "bg-[var(--z-surface-soft)] text-[var(--z-muted)]"}`}
                >
                  {t(d.label)}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-[var(--z-text)]">{t("Caption (optional)")}</span>
            <Textarea className="min-h-[72px]" maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </label>

          <div className="flex items-center justify-between gap-3 rounded-[14px] border border-[var(--z-border)] px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[var(--z-text)]">{t("Followers only")}</p>
              <p className="text-xs text-[var(--z-muted)]">{t("Only your followers can see and vote")}</p>
            </div>
            <Toggle checked={followersOnly} onChange={setFollowersOnly} label={t("Followers only")} />
          </div>

          <div className="flex items-center justify-between gap-3 pb-8">
            <p className="text-sm text-[var(--z-muted)]">{error ?? t("Ready to post")}</p>
            <Button onClick={() => void submit()} disabled={Boolean(error)} data-testid="poll-submit">
              {t("Post poll")}
            </Button>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
