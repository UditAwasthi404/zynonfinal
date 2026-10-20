/** Shared client-side export helpers for the local Instagram-style studio. */

export type CropAspect = "original" | "1:1" | "4:5" | "9:16" | "16:9";

export const CROP_ASPECTS: {
  id: CropAspect;
  label: string;
  ratio?: number;
}[] = [
  { id: "original", label: "Original" },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "9:16", label: "9:16", ratio: 9 / 16 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];

export type IgFilterId =
  | "none"
  | "clarendon"
  | "gingham"
  | "moon"
  | "lark"
  | "reyes"
  | "juno"
  | "slumber"
  | "aden"
  | "perpetua";

export const IG_FILTERS: {
  id: IgFilterId;
  label: string;
  /** CSS filter applied on top of adjust sliders */
  css: string;
}[] = [
  { id: "none", label: "Original", css: "none" },
  { id: "clarendon", label: "Clarendon", css: "contrast(1.2) saturate(1.35)" },
  { id: "gingham", label: "Gingham", css: "brightness(1.05) hue-rotate(-10deg) sepia(0.12)" },
  { id: "moon", label: "Moon", css: "grayscale(1) contrast(1.1) brightness(1.08)" },
  { id: "lark", label: "Lark", css: "contrast(0.9) brightness(1.1) saturate(1.25)" },
  { id: "reyes", label: "Reyes", css: "sepia(0.22) brightness(1.1) contrast(0.88) saturate(0.85)" },
  { id: "juno", label: "Juno", css: "contrast(1.15) saturate(1.4) hue-rotate(-8deg)" },
  { id: "slumber", label: "Slumber", css: "saturate(0.66) brightness(1.05)" },
  { id: "aden", label: "Aden", css: "hue-rotate(-20deg) contrast(0.9) saturate(0.85) brightness(1.2)" },
  { id: "perpetua", label: "Perpetua", css: "contrast(1.1) saturate(1.1) brightness(1.05)" },
];

export type AdjustState = {
  brightness: number; // 0.5–1.5, 1 = neutral
  contrast: number;
  saturate: number;
  warmth: number; // -1…1 → sepia / cool
  fade: number; // 0–1
};

export const DEFAULT_ADJUST: AdjustState = {
  brightness: 1,
  contrast: 1,
  saturate: 1,
  warmth: 0,
  fade: 0,
};

export function composeCssFilter(
  filterId: IgFilterId,
  adjust: AdjustState,
  intensity = 1,
): string {
  const preset = IG_FILTERS.find((f) => f.id === filterId)?.css ?? "none";
  const parts: string[] = [];

  if (preset !== "none" && intensity > 0) {
    // Approximate intensity by blending toward identity via opacity-like scale
    // (canvas can't lerp filters; we scale common channels).
    if (intensity >= 0.99) parts.push(preset);
    else {
      // Lighten preset by reducing contrast/saturate deltas toward 1
      parts.push(preset);
      parts.push(`opacity(${0.35 + intensity * 0.65})`);
    }
  }

  const { brightness, contrast, saturate, warmth, fade } = adjust;
  if (brightness !== 1) parts.push(`brightness(${brightness})`);
  if (contrast !== 1) parts.push(`contrast(${contrast})`);
  if (saturate !== 1) parts.push(`saturate(${saturate})`);
  if (warmth > 0.01) parts.push(`sepia(${warmth * 0.45})`);
  if (warmth < -0.01) parts.push(`hue-rotate(${warmth * -25}deg)`);
  if (fade > 0.01) {
    parts.push(`contrast(${1 - fade * 0.25})`);
    parts.push(`brightness(${1 + fade * 0.08})`);
  }

  return parts.length ? parts.join(" ") : "none";
}

/** Source crop rect inside a bitmap for a target aspect + focus point (0–1). */
export function sourceCropRect(
  sw: number,
  sh: number,
  aspect: CropAspect,
  focusX: number,
  focusY: number,
): { sx: number; sy: number; sWidth: number; sHeight: number } {
  const ratio = CROP_ASPECTS.find((a) => a.id === aspect)?.ratio;
  if (!ratio) {
    return { sx: 0, sy: 0, sWidth: sw, sHeight: sh };
  }

  let sWidth: number;
  let sHeight: number;
  if (sw / sh > ratio) {
    sHeight = sh;
    sWidth = sh * ratio;
  } else {
    sWidth = sw;
    sHeight = sw / ratio;
  }

  const maxX = Math.max(0, sw - sWidth);
  const maxY = Math.max(0, sh - sHeight);
  const sx = Math.min(maxX, Math.max(0, focusX * sw - sWidth / 2));
  const sy = Math.min(maxY, Math.max(0, focusY * sh - sHeight / 2));
  return { sx, sy, sWidth, sHeight };
}

export async function bitmapFromFile(file: File): Promise<ImageBitmap> {
  return createImageBitmap(file);
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = src;
  });
}

export type Overlay =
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
      kind: "emoji";
      emoji: string;
      x: number;
      y: number;
      size: number;
    };

export async function exportEditedImage(opts: {
  source: CanvasImageSource & { width: number; height: number };
  aspect: CropAspect;
  focusX: number;
  focusY: number;
  filterId: IgFilterId;
  filterIntensity: number;
  adjust: AdjustState;
  overlays: Overlay[];
  strokes?: HTMLCanvasElement | null;
  maxEdge?: number;
}): Promise<Blob> {
  const {
    source,
    aspect,
    focusX,
    focusY,
    filterId,
    filterIntensity,
    adjust,
    overlays,
    strokes,
    maxEdge = 1920,
  } = opts;

  const crop = sourceCropRect(
    source.width,
    source.height,
    aspect,
    focusX,
    focusY,
  );
  let outW = Math.round(crop.sWidth);
  let outH = Math.round(crop.sHeight);
  const scale = Math.min(1, maxEdge / Math.max(outW, outH));
  outW = Math.max(1, Math.round(outW * scale));
  outH = Math.max(1, Math.round(outH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unsupported");

  ctx.filter = composeCssFilter(filterId, adjust, filterIntensity);
  ctx.drawImage(
    source,
    crop.sx,
    crop.sy,
    crop.sWidth,
    crop.sHeight,
    0,
    0,
    outW,
    outH,
  );
  ctx.filter = "none";

  if (strokes && strokes.width > 0) {
    // Strokes are authored in the preview frame — stretch onto the final crop.
    ctx.drawImage(strokes, 0, 0, outW, outH);
  }

  for (const o of overlays) {
    if (o.kind === "text") {
      ctx.fillStyle = o.color;
      ctx.font = `bold ${Math.max(14, o.size * scale)}px system-ui, sans-serif`;
      ctx.textBaseline = "top";
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 4;
      ctx.fillText(o.text, o.x * outW, o.y * outH);
      ctx.shadowBlur = 0;
    } else {
      ctx.font = `${Math.max(28, o.size * scale)}px system-ui, sans-serif`;
      ctx.textBaseline = "top";
      ctx.fillText(o.emoji, o.x * outW, o.y * outH);
    }
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob) throw new Error("Export failed");
  return blob;
}

/** Trim via MediaRecorder + captureStream (Chromium). No-op if range ≈ full. */
export async function trimVideo(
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
