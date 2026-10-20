"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type Tool = "draw" | "text";

type Overlay =
  | {
      id: string;
      kind: "text";
      text: string;
      x: number;
      y: number;
      color: string;
      size: number;
    }
  | {
      id: string;
      kind: "sticker";
      src: string;
      x: number;
      y: number;
      w: number;
      label?: string;
    }
  | {
      id: string;
      kind: "emoji";
      emoji: string;
      x: number;
      y: number;
      size: number;
    };

type FilterId = "none" | "mono" | "warm" | "cool" | "fade" | "punch";

const FILTERS: { id: FilterId; label: string; css: string }[] = [
  { id: "none", label: "Original", css: "none" },
  { id: "mono", label: "Mono", css: "grayscale(1) contrast(1.05)" },
  { id: "warm", label: "Warm", css: "sepia(0.35) saturate(1.15)" },
  { id: "cool", label: "Cool", css: "hue-rotate(195deg) saturate(0.85)" },
  { id: "fade", label: "Fade", css: "contrast(0.9) brightness(1.08) saturate(0.75)" },
  { id: "punch", label: "Punch", css: "contrast(1.2) saturate(1.35)" },
];

/** Open-source / public-domain friendly sticker pack (emoji + Lorem Picsum). */
const EMOJI_STICKERS = ["✨", "🔥", "💛", "🎬", "🌙", "⚡", "🌿", "🎵", "📸", "🚀"];
const PICSUM_STICKERS = [
  { id: "p1", seed: "zynon-a", label: "Texture A" },
  { id: "p2", seed: "zynon-b", label: "Texture B" },
  { id: "p3", seed: "zynon-c", label: "Texture C" },
  { id: "p4", seed: "zynon-d", label: "Texture D" },
  { id: "p5", seed: "zynon-e", label: "Texture E" },
  { id: "p6", seed: "zynon-f", label: "Texture F" },
];

function picsumUrl(seed: string, size = 256) {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${size}/${size}`;
}

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // crossOrigin on blob:/data: URLs breaks load in Chromium — only for http(s).
    if (/^https?:\/\//i.test(src)) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

/** Prefer createImageBitmap for local Files — reliable, no CORS quirks. */
async function bitmapFromFile(file: File): Promise<ImageBitmap> {
  return createImageBitmap(file);
}

async function exportImageCanvas(
  source: CanvasImageSource & { width: number; height: number },
  overlays: Overlay[],
  filter: FilterId,
  rotation: number,
  strokes: ImageData | null,
  strokeCanvas: HTMLCanvasElement | null,
): Promise<Blob> {
  const filterCss = FILTERS.find((f) => f.id === filter)?.css ?? "none";
  const rad = ((rotation % 360) * Math.PI) / 180;
  const swap = Math.abs(rotation % 180) === 90;
  const sw = source.width;
  const sh = source.height;
  const outW = swap ? sh : sw;
  const outH = swap ? sw : sh;

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");

  ctx.save();
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate(rad);
  ctx.filter = filterCss === "none" ? "none" : filterCss;
  ctx.drawImage(source, -sw / 2, -sh / 2, sw, sh);
  ctx.restore();

  if (strokeCanvas) {
    ctx.drawImage(strokeCanvas, 0, 0, outW, outH);
  } else if (strokes) {
    const tmp = document.createElement("canvas");
    tmp.width = strokes.width;
    tmp.height = strokes.height;
    tmp.getContext("2d")?.putImageData(strokes, 0, 0);
    ctx.drawImage(tmp, 0, 0, outW, outH);
  }

  for (const o of overlays) {
    if (o.kind === "text") {
      ctx.fillStyle = o.color;
      ctx.font = `700 ${o.size}px "Space Grotesk", system-ui, sans-serif`;
      ctx.textBaseline = "top";
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 4;
      ctx.fillText(o.text, o.x * outW, o.y * outH);
      ctx.shadowBlur = 0;
    } else if (o.kind === "emoji") {
      ctx.font = `${o.size}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillText(o.emoji, o.x * outW, o.y * outH);
    } else {
      try {
        const sticker = await loadImage(o.src);
        const w = o.w * outW;
        const h = (sticker.height / sticker.width) * w;
        ctx.drawImage(sticker, o.x * outW, o.y * outH, w, h);
      } catch {
        /* skip failed sticker */
      }
    }
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.92),
  );
  if (!blob) throw new Error("Export failed");
  return blob;
}

async function trimVideo(
  file: File,
  startSec: number,
  endSec: number,
): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement("video");
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Could not read video"));
    });
    const duration = Number.isFinite(video.duration) ? video.duration : endSec;
    const from = Math.max(0, Math.min(startSec, duration - 0.2));
    const to = Math.max(from + 0.2, Math.min(endSec, duration));

    // If nothing meaningful to trim, return original.
    if (from <= 0.05 && to >= duration - 0.05) {
      return file;
    }

    video.currentTime = from;
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
    });

    const capture = video as HTMLVideoElement & {
      captureStream?: (frameRate?: number) => MediaStream;
      mozCaptureStream?: (frameRate?: number) => MediaStream;
    };
    const stream =
      capture.captureStream?.(30) ?? capture.mozCaptureStream?.(30) ?? null;
    if (!stream) {
      throw new Error("Video trim needs a Chromium-based browser");
    }

    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : "";
    if (!mime) throw new Error("MediaRecorder unsupported");

    const chunks: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const done = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
      recorder.onerror = () => reject(new Error("Trim failed"));
    });

    recorder.start(100);
    await video.play();
    await new Promise<void>((resolve) => {
      const tick = () => {
        if (video.currentTime >= to || video.ended || video.paused) {
          video.pause();
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      tick();
    });
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    return await done;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function MediaCanvasEditor({
  file,
  onDone,
  onSkip,
  storyAspect = false,
}: {
  file: File;
  onDone: (next: File) => void;
  onSkip: () => void;
  /** Prefer 9:16 framing hints for stories */
  storyAspect?: boolean;
}) {
  const t = useT();
  const isVideo = file.type.startsWith("video/");
  // Create inside effect — useMemo + Strict Mode revoke leaves a dead blob URL.
  const [srcUrl, setSrcUrl] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokeRef = useRef<HTMLCanvasElement>(null);
  const draw = useRef(false);
  const [tool, setTool] = useState<Tool>("draw");
  const [color, setColor] = useState("#ffffff");
  const [brush, setBrush] = useState(4);
  const [filter, setFilter] = useState<FilterId>("none");
  const [rotation, setRotation] = useState(0);
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [textDraft, setTextDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [panel, setPanel] = useState<"tools" | "stickers" | "filters" | "video">(
    isVideo ? "video" : "tools",
  );
  const bitmapRef = useRef<ImageBitmap | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrcUrl(url);
    setReady(false);
    setError(null);
    return () => {
      URL.revokeObjectURL(url);
      bitmapRef.current?.close();
      bitmapRef.current = null;
    };
  }, [file]);

  /** Size the stroke canvas to the source pixels so brush coords match export. */
  const syncStrokeCanvas = useCallback(async () => {
    if (isVideo) {
      setReady(true);
      return;
    }
    if (!srcUrl) return;
    const stroke = strokeRef.current;
    if (!stroke) return;

    let bitmap = bitmapRef.current;
    if (!bitmap) {
      try {
        bitmap = await bitmapFromFile(file);
      } catch {
        // Fallback for odd codecs: decode via blob URL without CORS flag.
        const img = await loadImage(srcUrl);
        bitmap = await createImageBitmap(img);
      }
      bitmapRef.current = bitmap;
    }

    if (stroke.width !== bitmap.width || stroke.height !== bitmap.height) {
      stroke.width = bitmap.width;
      stroke.height = bitmap.height;
    }
    // Keep a 1×1 base canvas if present (unused for display).
    const canvas = canvasRef.current;
    if (canvas && (canvas.width !== bitmap.width || canvas.height !== bitmap.height)) {
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
    }
    setReady(true);
    setError(null);
  }, [file, isVideo, srcUrl]);

  useEffect(() => {
    let cancelled = false;
    void syncStrokeCanvas()
      .then(() => {
        if (cancelled) return;
      })
      .catch(() => {
        if (cancelled) return;
        // Preview still works via <img>; export retries bitmap decode on Apply.
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [syncStrokeCanvas]);

  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (tool !== "draw" || isVideo) return;
    const stroke = strokeRef.current;
    const base = canvasRef.current;
    if (!stroke || !base) return;
    if (stroke.width !== base.width) {
      stroke.width = base.width;
      stroke.height = base.height;
    }
    const ctx = stroke.getContext("2d");
    if (!ctx) return;
    draw.current = true;
    stroke.setPointerCapture(e.pointerId);
    const rect = stroke.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * stroke.width;
    const y = ((e.clientY - rect.top) / rect.height) * stroke.height;
    ctx.strokeStyle = color;
    ctx.lineWidth = brush * (stroke.width / Math.max(rect.width, 1));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!draw.current || tool !== "draw") return;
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

  function onPointerUp() {
    draw.current = false;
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
        x: 0.08,
        y: 0.12 + prev.filter((p) => p.kind === "text").length * 0.08,
        color,
        size: storyAspect ? 56 : 42,
      },
    ]);
    setTextDraft("");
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
        size: 72,
      },
    ]);
  }

  function addPicsum(seed: string, label: string) {
    setOverlays((prev) => [
      ...prev,
      {
        id: uid(),
        kind: "sticker",
        src: picsumUrl(seed, 320),
        x: 0.55,
        y: 0.55,
        w: 0.28,
        label,
      },
    ]);
  }

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      if (isVideo) {
        const blob = await trimVideo(file, trimStart, trimEnd);
        const name = file.name.replace(/\.[^.]+$/, "") + "-edit.webm";
        onDone(new File([blob], name, { type: blob.type || "video/webm" }));
        return;
      }
      const bitmap = bitmapRef.current ?? (await bitmapFromFile(file));
      bitmapRef.current = bitmap;
      const blob = await exportImageCanvas(
        bitmap,
        overlays,
        filter,
        rotation,
        null,
        strokeRef.current,
      );
      const name = file.name.replace(/\.[^.]+$/, "") + "-edit.jpg";
      onDone(new File([blob], name, { type: "image/jpeg" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("Could not save edit"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="z-glyph">{t("Canvas editor")}</p>
        <p className="text-[10px] text-[var(--z-muted)]">
          {isVideo ? t("Trim clip") : t("Draw · text · stickers · filters")}
        </p>
      </div>

      <div
        className={[
          "relative overflow-hidden rounded-[14px] border border-[var(--z-border)] bg-black",
          storyAspect ? "aspect-[9/16] max-h-[min(58dvh,520px)] mx-auto w-full max-w-[320px]" : "aspect-[4/5] max-h-[min(52dvh,480px)]",
        ].join(" ")}
      >
        {isVideo && srcUrl ? (
          <video
            key={srcUrl}
            ref={videoRef}
            src={srcUrl}
            className="absolute inset-0 h-full w-full object-contain"
            controls
            playsInline
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              setDuration(d);
              setTrimStart(0);
              setTrimEnd(d);
              setReady(true);
            }}
          />
        ) : !isVideo && srcUrl ? (
          <div
            className="absolute inset-0"
            style={{
              transform: `rotate(${rotation}deg)`,
              filter: FILTERS.find((f) => f.id === filter)?.css,
            }}
          >
            {/* Blob preview via <img> — never blocked by canvas CORS. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={srcUrl}
              src={srcUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-contain"
              draggable={false}
              onLoad={() => {
                setReady(true);
                setError(null);
              }}
              onError={() => setError(t("Could not open this media."))}
            />
            <canvas ref={canvasRef} className="hidden" aria-hidden />
            <canvas
              ref={strokeRef}
              className="absolute inset-0 h-full w-full touch-none object-contain"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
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
                    fontSize: Math.max(14, o.size * 0.35),
                  }}
                >
                  {o.text}
                </span>
              ) : o.kind === "emoji" ? (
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
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={o.id}
                  src={o.src}
                  alt={o.label ?? ""}
                  className="pointer-events-none absolute rounded-md object-cover shadow"
                  style={{
                    left: `${o.x * 100}%`,
                    top: `${o.y * 100}%`,
                    width: `${o.w * 100}%`,
                  }}
                />
              ),
            )}
          </div>
        ) : null}
        {!ready ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <Spinner />
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["tools", t("Tools")],
            ["stickers", t("Stickers")],
            ["filters", t("Filters")],
            ...(isVideo ? ([["video", t("Trim")]] as const) : []),
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPanel(id)}
            className={[
              "rounded-[8px] border px-3 py-1.5 text-[12px] font-semibold",
              panel === id
                ? "border-[var(--z-text)] bg-[var(--z-text)] text-[var(--z-bg)]"
                : "border-[var(--z-border)] text-[var(--z-muted)]",
            ].join(" ")}
          >
            {label}
          </button>
        ))}
      </div>

      {panel === "tools" && !isVideo ? (
        <div className="space-y-2 rounded-[12px] border border-[var(--z-border)] bg-[var(--z-surface)] p-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["draw", t("Draw")],
                ["text", t("Text")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTool(id)}
                className={[
                  "rounded-full px-3 py-1 text-[12px] font-semibold",
                  tool === id
                    ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                    : "border border-[var(--z-border)] text-[var(--z-muted)]",
                ].join(" ")}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              className="rounded-full border border-[var(--z-border)] px-3 py-1 text-[12px] font-semibold text-[var(--z-muted)]"
            >
              {t("Rotate")}
            </button>
            <button
              type="button"
              onClick={() => {
                const s = strokeRef.current?.getContext("2d");
                if (s && strokeRef.current) {
                  s.clearRect(0, 0, strokeRef.current.width, strokeRef.current.height);
                }
                setOverlays([]);
              }}
              className="rounded-full border border-[var(--z-border)] px-3 py-1 text-[12px] font-semibold text-[var(--z-muted)]"
            >
              {t("Clear")}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-[11px] text-[var(--z-muted)]">
              {t("Color")}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="ml-2 h-7 w-9 cursor-pointer rounded border border-[var(--z-border)] bg-transparent"
              />
            </label>
            <label className="text-[11px] text-[var(--z-muted)]">
              {t("Brush")}
              <input
                type="range"
                min={2}
                max={28}
                value={brush}
                onChange={(e) => setBrush(Number(e.target.value))}
                className="ml-2 align-middle"
              />
            </label>
          </div>
          {tool === "text" ? (
            <div className="flex gap-2">
              <input
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder={t("Add text…")}
                className="h-9 min-w-0 flex-1 rounded-[8px] border border-[var(--z-border)] bg-[var(--z-bg)] px-3 text-[13px]"
              />
              <Button type="button" size="sm" onClick={addText}>
                {t("Add")}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {panel === "stickers" && !isVideo ? (
        <div className="space-y-3 rounded-[12px] border border-[var(--z-border)] bg-[var(--z-surface)] p-3">
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--z-muted)]">
              {t("Emoji")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EMOJI_STICKERS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => addEmoji(e)}
                  className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--z-border)] text-lg hover:bg-[var(--z-hover)]"
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--z-muted)]">
              {t("Open photos")} · Picsum
            </p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {PICSUM_STICKERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addPicsum(p.seed, p.label)}
                  className="overflow-hidden rounded-[8px] border border-[var(--z-border)]"
                  title={p.label}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={picsumUrl(p.seed, 120)}
                    alt={p.label}
                    className="aspect-square w-full object-cover"
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[10px] text-[var(--z-muted)]">
              {t("Photos via Lorem Picsum (open source demo images).")}
            </p>
          </div>
        </div>
      ) : null}

      {panel === "filters" && !isVideo ? (
        <div className="flex flex-wrap gap-1.5 rounded-[12px] border border-[var(--z-border)] bg-[var(--z-surface)] p-3">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={[
                "rounded-full px-3 py-1.5 text-[12px] font-semibold",
                filter === f.id
                  ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                  : "border border-[var(--z-border)] text-[var(--z-muted)]",
              ].join(" ")}
            >
              {f.label}
            </button>
          ))}
        </div>
      ) : null}

      {panel === "video" && isVideo ? (
        <div className="space-y-2 rounded-[12px] border border-[var(--z-border)] bg-[var(--z-surface)] p-3">
          <p className="text-[12px] text-[var(--z-muted)]">
            {t("Trim start and end, then apply. Exports as WebM in supported browsers.")}
          </p>
          <label className="block text-[11px] font-semibold text-[var(--z-muted)]">
            {t("Start")} · {trimStart.toFixed(1)}s
            <input
              type="range"
              min={0}
              max={Math.max(duration, 0.1)}
              step={0.1}
              value={trimStart}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTrimStart(Math.min(v, trimEnd - 0.2));
                if (videoRef.current) videoRef.current.currentTime = v;
              }}
              className="mt-1 w-full"
            />
          </label>
          <label className="block text-[11px] font-semibold text-[var(--z-muted)]">
            {t("End")} · {trimEnd.toFixed(1)}s
            <input
              type="range"
              min={0}
              max={Math.max(duration, 0.1)}
              step={0.1}
              value={trimEnd}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTrimEnd(Math.max(v, trimStart + 0.2));
              }}
              className="mt-1 w-full"
            />
          </label>
        </div>
      ) : null}

      {error ? (
        <p className="text-[12px] text-[var(--z-danger)]">{error}</p>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onSkip} disabled={busy}>
          {t("Skip edit")}
        </Button>
        <Button type="button" size="sm" onClick={() => void apply()} disabled={busy || !ready}>
          {busy ? t("Saving…") : t("Apply edit")}
        </Button>
      </div>
    </div>
  );
}
