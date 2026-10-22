"use client";

/**
 * Fully local Instagram-style media editor.
 * Inspired by OpenPost / vue-fabric-editor / CapCut-class flows, but runs
 * entirely in-tab — no iframes, no redirects to third-party hosts.
 *
 * Steps: Crop → Filter → Adjust → Markup (images) · Trim (video)
 * Engines: Canvas 2D + ImageBitmap; MediaRecorder trim; optional FFmpeg mute.
 */
import { friendlyError } from "@/lib/api";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import dynamic from "next/dynamic";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  CROP_ASPECTS,
  DEFAULT_ADJUST,
  IG_FILTERS,
  bitmapFromFile,
  composeCssFilter,
  exportEditedImage,
  trimVideo,
  type AdjustState,
  type CropAspect,
  type IgFilterId,
  type Overlay,
} from "@/lib/media-edit-export";

const FfmpegVideoLab = dynamic(
  () =>
    import("@/components/create/ffmpeg-video-lab").then((m) => m.FfmpegVideoLab),
  { ssr: false, loading: () => <Spinner size="sm" /> },
);

type Tab = "crop" | "filter" | "adjust" | "markup" | "trim" | "pro";

const EMOJIS = ["✨", "🔥", "💛", "🎬", "🌙", "⚡", "🌿", "🎵", "📸", "🚀", "💜", "⭐"];

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function fmt(sec: number) {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${r.toString().padStart(2, "0")}`;
}

export function InstaMediaStudio({
  file,
  onDone,
  onSkip,
  storyAspect = false,
}: {
  file: File;
  onDone: (next: File) => void;
  onSkip: () => void;
  storyAspect?: boolean;
}) {
  const t = useT();
  const isVideo = file.type.startsWith("video/");
  const [tab, setTab] = useState<Tab>(isVideo ? "trim" : "crop");
  const [srcUrl, setSrcUrl] = useState("");
  const [aspect, setAspect] = useState<CropAspect>(
    storyAspect ? "9:16" : "1:1",
  );
  const [focus, setFocus] = useState({ x: 0.5, y: 0.5 });
  const [filterId, setFilterId] = useState<IgFilterId>("none");
  const [filterIntensity, setFilterIntensity] = useState(1);
  const [adjust, setAdjust] = useState<AdjustState>(DEFAULT_ADJUST);
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [textDraft, setTextDraft] = useState("");
  const [drawColor, setDrawColor] = useState("#ffffff");
  const [brush, setBrush] = useState(4);
  const [drawing, setDrawing] = useState(false);
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [showPro, setShowPro] = useState(false);

  const bitmapRef = useRef<ImageBitmap | null>(null);
  const strokeRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; fx: number; fy: number } | null>(
    null,
  );
  const paint = useRef(false);

  const filterCss = composeCssFilter(filterId, adjust, filterIntensity);
  const frameRatio =
    CROP_ASPECTS.find((a) => a.id === aspect)?.ratio ??
    (storyAspect ? 9 / 16 : 4 / 5);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrcUrl(url);
    setReady(false);
    setError(null);
    setOverlays([]);
    setFilterId("none");
    setAdjust(DEFAULT_ADJUST);
    setFocus({ x: 0.5, y: 0.5 });
    setAspect(storyAspect ? "9:16" : isVideo ? "original" : "1:1");
    setTab(isVideo ? "trim" : "crop");
    return () => {
      URL.revokeObjectURL(url);
      bitmapRef.current?.close();
      bitmapRef.current = null;
    };
  }, [file, isVideo, storyAspect]);

  const ensureBitmap = useCallback(async () => {
    if (bitmapRef.current) return bitmapRef.current;
    const bmp = await bitmapFromFile(file);
    bitmapRef.current = bmp;
    return bmp;
  }, [file]);

  useEffect(() => {
    if (isVideo || !srcUrl) return;
    let cancelled = false;
    void ensureBitmap()
      .then(() => {
        if (cancelled) return;
        const stroke = strokeRef.current;
        const frame = frameRef.current;
        if (stroke && frame) {
          const w = Math.max(1, Math.round(frame.clientWidth * 2));
          const h = Math.max(1, Math.round(frame.clientHeight * 2));
          if (stroke.width !== w || stroke.height !== h) {
            stroke.width = w;
            stroke.height = h;
          }
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [ensureBitmap, isVideo, srcUrl, aspect]);

  function onFramePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (tab !== "crop" || isVideo) return;
    const el = frameRef.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, fx: focus.x, fy: focus.y };
  }

  function onFramePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current || tab !== "crop") return;
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dx = (e.clientX - drag.current.x) / rect.width;
    const dy = (e.clientY - drag.current.y) / rect.height;
    setFocus({
      x: Math.min(1, Math.max(0, drag.current.fx - dx)),
      y: Math.min(1, Math.max(0, drag.current.fy - dy)),
    });
  }

  function onFramePointerUp() {
    drag.current = null;
  }

  function onStrokeDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (tab !== "markup" || !drawing || isVideo) return;
    const stroke = strokeRef.current;
    if (!stroke) return;
    const ctx = stroke.getContext("2d");
    if (!ctx) return;
    paint.current = true;
    stroke.setPointerCapture(e.pointerId);
    const rect = stroke.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * stroke.width;
    const y = ((e.clientY - rect.top) / rect.height) * stroke.height;
    ctx.strokeStyle = drawColor;
    ctx.lineWidth = brush * (stroke.width / Math.max(rect.width, 1));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function onStrokeMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!paint.current) return;
    const stroke = strokeRef.current;
    if (!stroke) return;
    const ctx = stroke.getContext("2d");
    if (!ctx) return;
    const rect = stroke.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * stroke.width;
    const y = ((e.clientY - rect.top) / rect.height) * stroke.height;
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function onStrokeUp() {
    paint.current = false;
  }

  function addEmoji(emoji: string) {
    setOverlays((prev) => [
      ...prev,
      {
        id: uid(),
        kind: "emoji",
        emoji,
        x: 0.35 + Math.random() * 0.2,
        y: 0.35 + Math.random() * 0.2,
        size: 64,
      },
    ]);
  }

  function addText() {
    const text = textDraft.trim();
    if (!text) return;
    setOverlays((prev) => [
      ...prev,
      {
        id: uid(),
        kind: "text",
        text,
        x: 0.12,
        y: 0.72,
        color: drawColor,
        size: 42,
      },
    ]);
    setTextDraft("");
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      if (isVideo) {
        const blob = await trimVideo(file, trimStart, trimEnd);
        const name = file.name.replace(/\.[^.]+$/, "") + "-edit.webm";
        onDone(new File([blob], name, { type: blob.type || "video/webm" }));
        return;
      }
      const bmp = await ensureBitmap();
      const blob = await exportEditedImage({
        source: bmp,
        aspect,
        focusX: focus.x,
        focusY: focus.y,
        filterId,
        filterIntensity,
        adjust,
        overlays,
        strokes: strokeRef.current,
      });
      const name = file.name.replace(/\.[^.]+$/, "") + "-edit.jpg";
      onDone(new File([blob], name, { type: "image/jpeg" }));
    } catch (err) {
      setError(friendlyError(err, t("Could not save edit")));
    } finally {
      setBusy(false);
    }
  }

  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: "crop", label: t("Crop"), show: !isVideo },
    { id: "filter", label: t("Filter"), show: !isVideo },
    { id: "adjust", label: t("Edit"), show: !isVideo },
    { id: "markup", label: t("Markup"), show: !isVideo },
    { id: "trim", label: t("Trim"), show: isVideo },
    { id: "pro", label: t("Pro"), show: isVideo },
  ];

  if (showPro && isVideo) {
    return (
      <FfmpegVideoLab
        file={file}
        onExport={onDone}
        onCancel={() => setShowPro(false)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Top bar — IG create chrome */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onSkip}
          className="text-[13px] font-semibold text-[var(--z-muted)] hover:text-[var(--z-text)]"
        >
          {t("Cancel")}
        </button>
        <p className="text-[14px] font-semibold tracking-[-0.02em]">
          {t("Edit")}
        </p>
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => void finish()}
        >
          {busy ? <Spinner size="sm" /> : t("Next")}
        </Button>
      </div>

      {/* Preview stage */}
      <div
        ref={frameRef}
        className="relative mx-auto w-full overflow-hidden rounded-[4px] bg-black touch-none"
        style={{
          aspectRatio: String(frameRatio),
          maxHeight: storyAspect
            ? "min(58dvh, 520px)"
            : "min(52dvh, 480px)",
          maxWidth: storyAspect ? "320px" : undefined,
        }}
        onPointerDown={onFramePointerDown}
        onPointerMove={onFramePointerMove}
        onPointerUp={onFramePointerUp}
        onPointerCancel={onFramePointerUp}
      >
        {srcUrl && isVideo ? (
          <video
            key={srcUrl}
            src={srcUrl}
            className="absolute inset-0 h-full w-full object-contain"
            controls
            playsInline
            muted
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              setDuration(d);
              setTrimStart(0);
              setTrimEnd(d);
              setReady(true);
            }}
          />
        ) : null}

        {srcUrl && !isVideo ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={srcUrl}
              src={srcUrl}
              alt=""
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full select-none"
              style={{
                objectFit: aspect === "original" ? "contain" : "cover",
                objectPosition: `${focus.x * 100}% ${focus.y * 100}%`,
                filter: filterCss,
              }}
              onLoad={() => setReady(true)}
              onError={() => setError(t("Could not open this media."))}
            />
            {tab === "crop" ? (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    "linear-gradient(to right, transparent 32.9%, rgba(255,255,255,0.22) 33%, rgba(255,255,255,0.22) 33.2%, transparent 33.3%), linear-gradient(to right, transparent 65.9%, rgba(255,255,255,0.22) 66%, rgba(255,255,255,0.22) 66.2%, transparent 66.3%), linear-gradient(to bottom, transparent 32.9%, rgba(255,255,255,0.22) 33%, rgba(255,255,255,0.22) 33.2%, transparent 33.3%), linear-gradient(to bottom, transparent 65.9%, rgba(255,255,255,0.22) 66%, rgba(255,255,255,0.22) 66.2%, transparent 66.3%)",
                }}
              />
            ) : null}
            <canvas
              ref={strokeRef}
              className={[
                "absolute inset-0 h-full w-full object-cover",
                tab === "markup" && drawing
                  ? "touch-none cursor-crosshair"
                  : "pointer-events-none",
              ].join(" ")}
              onPointerDown={onStrokeDown}
              onPointerMove={onStrokeMove}
              onPointerUp={onStrokeUp}
              onPointerCancel={onStrokeUp}
            />
            {overlays.map((o) =>
              o.kind === "text" ? (
                <span
                  key={o.id}
                  className="pointer-events-none absolute font-bold drop-shadow"
                  style={{
                    left: `${o.x * 100}%`,
                    top: `${o.y * 100}%`,
                    color: o.color,
                    fontSize: Math.max(14, o.size * 0.4),
                  }}
                >
                  {o.text}
                </span>
              ) : (
                <span
                  key={o.id}
                  className="pointer-events-none absolute"
                  style={{
                    left: `${o.x * 100}%`,
                    top: `${o.y * 100}%`,
                    fontSize: 36,
                  }}
                >
                  {o.emoji}
                </span>
              ),
            )}
          </>
        ) : null}

        {!ready ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <Spinner />
          </div>
        ) : null}
      </div>

      {/* Bottom tabs */}
      <div className="flex justify-center gap-1 border-b border-[var(--z-border)] pb-1">
        {tabs
          .filter((x) => x.show)
          .map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => {
                if (x.id === "pro") {
                  setShowPro(true);
                  return;
                }
                setTab(x.id);
              }}
              className={[
                "min-w-[4.5rem] px-2 py-2 text-[12px] font-semibold uppercase tracking-[0.06em]",
                tab === x.id
                  ? "border-b-2 border-[var(--z-text)] text-[var(--z-text)]"
                  : "text-[var(--z-muted)]",
              ].join(" ")}
            >
              {x.label}
            </button>
          ))}
      </div>

      {/* Panels */}
      {tab === "crop" ? (
        <div className="space-y-2">
          <p className="text-center text-[11px] text-[var(--z-muted)]">
            {t("Drag to reposition · pick a ratio")}
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {CROP_ASPECTS.filter((a) =>
              storyAspect ? a.id === "9:16" || a.id === "original" : true,
            ).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAspect(a.id)}
                className={[
                  "rounded-[8px] border px-3 py-1.5 text-[12px] font-semibold",
                  aspect === a.id
                    ? "border-[var(--z-text)] bg-[var(--z-text)] text-[var(--z-bg)]"
                    : "border-[var(--z-border)] text-[var(--z-muted)]",
                ].join(" ")}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "filter" ? (
        <div className="space-y-3">
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {IG_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  if (filterId === f.id && f.id !== "none") {
                    setFilterIntensity((v) => (v < 1 ? 1 : 0.55));
                  } else {
                    setFilterId(f.id);
                    setFilterIntensity(1);
                  }
                }}
                className="shrink-0 space-y-1 text-center"
              >
                <div
                  className={[
                    "h-16 w-16 overflow-hidden rounded-[8px] border-2 bg-[var(--z-surface)]",
                    filterId === f.id
                      ? "border-[var(--z-text)]"
                      : "border-transparent",
                  ].join(" ")}
                >
                  {srcUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={srcUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      style={{
                        filter: composeCssFilter(f.id, DEFAULT_ADJUST, 1),
                      }}
                    />
                  ) : null}
                </div>
                <span className="block text-[10px] font-medium text-[var(--z-muted)]">
                  {f.label}
                </span>
              </button>
            ))}
          </div>
          {filterId !== "none" ? (
            <label className="flex items-center gap-3 text-[12px] text-[var(--z-muted)]">
              <span className="w-16 shrink-0">{t("Strength")}</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={filterIntensity}
                onChange={(e) => setFilterIntensity(Number(e.target.value))}
                className="w-full"
              />
            </label>
          ) : null}
        </div>
      ) : null}

      {tab === "adjust" ? (
        <div className="space-y-3 px-1">
          {(
            [
              ["brightness", t("Brightness"), 0.5, 1.5],
              ["contrast", t("Contrast"), 0.5, 1.5],
              ["saturate", t("Saturation"), 0, 2],
              ["warmth", t("Warmth"), -1, 1],
              ["fade", t("Fade"), 0, 1],
            ] as const
          ).map(([key, label, min, max]) => (
            <label
              key={key}
              className="flex items-center gap-3 text-[12px] text-[var(--z-muted)]"
            >
              <span className="w-20 shrink-0">{label}</span>
              <input
                type="range"
                min={min}
                max={max}
                step={0.02}
                value={adjust[key]}
                onChange={(e) =>
                  setAdjust((prev) => ({
                    ...prev,
                    [key]: Number(e.target.value),
                  }))
                }
                className="w-full"
              />
            </label>
          ))}
          <button
            type="button"
            className="text-[12px] font-semibold text-[var(--z-muted)] underline"
            onClick={() => setAdjust(DEFAULT_ADJUST)}
          >
            {t("Reset")}
          </button>
        </div>
      ) : null}

      {tab === "markup" ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setDrawing((v) => !v)}
              className={[
                "rounded-[8px] border px-3 py-1.5 text-[12px] font-semibold",
                drawing
                  ? "border-[var(--z-text)] bg-[var(--z-text)] text-[var(--z-bg)]"
                  : "border-[var(--z-border)]",
              ].join(" ")}
            >
              {t("Draw")}
            </button>
            {["#ffffff", "#f43f5e", "#fbbf24", "#38bdf8", "#000000"].map(
              (c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  onClick={() => setDrawColor(c)}
                  className="h-8 w-8 rounded-full border border-[var(--z-border)]"
                  style={{
                    background: c,
                    outline:
                      drawColor === c ? "2px solid var(--z-text)" : undefined,
                    outlineOffset: 2,
                  }}
                />
              ),
            )}
            <label className="flex items-center gap-2 text-[11px] text-[var(--z-muted)]">
              {t("Size")}
              <input
                type="range"
                min={2}
                max={18}
                value={brush}
                onChange={(e) => setBrush(Number(e.target.value))}
              />
            </label>
          </div>
          <div className="flex gap-2">
            <input
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder={t("Add text…")}
              className="z-input min-w-0 flex-1 text-[13px]"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addText();
                }
              }}
            />
            <Button type="button" size="sm" variant="ghost" onClick={addText}>
              {t("Add")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                className="rounded-[8px] border border-[var(--z-border)] px-2 py-1 text-[18px]"
                onClick={() => addEmoji(e)}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "trim" && isVideo ? (
        <div className="space-y-3 px-1">
          <p className="text-center text-[11px] text-[var(--z-muted)]">
            {fmt(trimStart)} – {fmt(trimEnd)}
            {duration ? ` · ${fmt(duration)}` : ""}
          </p>
          <label className="flex items-center gap-3 text-[12px] text-[var(--z-muted)]">
            <span className="w-14 shrink-0">{t("Start")}</span>
            <input
              type="range"
              min={0}
              max={Math.max(duration, 0.1)}
              step={0.05}
              value={trimStart}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTrimStart(Math.min(v, trimEnd - 0.2));
              }}
              className="w-full"
            />
          </label>
          <label className="flex items-center gap-3 text-[12px] text-[var(--z-muted)]">
            <span className="w-14 shrink-0">{t("End")}</span>
            <input
              type="range"
              min={0}
              max={Math.max(duration, 0.1)}
              step={0.05}
              value={trimEnd}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTrimEnd(Math.max(v, trimStart + 0.2));
              }}
              className="w-full"
            />
          </label>
          <p className="text-[10px] text-[var(--z-muted)]">
            {t("Need mute, speed, or compress? Open Pro (FFmpeg, on-device).")}
          </p>
        </div>
      ) : null}

      {error ? (
        <p className="text-[12px] text-[var(--z-danger)]">{error}</p>
      ) : null}

      <p className="text-center text-[10px] text-[var(--z-muted)]">
        {t("100% on your device — nothing uploaded until you share.")}
      </p>
    </div>
  );
}
