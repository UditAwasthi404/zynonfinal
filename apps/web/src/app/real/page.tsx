"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/providers/auth-provider";
import { useUploadQueue } from "@/providers/upload-queue-provider";
import { LoadingScreen } from "@/components/ui/loading-screen";
import { toast } from "@/components/ui/toaster";
import { BoltIcon, CloseIcon } from "@/components/ui/icons";

type Phase = "idle" | "starting" | "live" | "capturing" | "review" | "error";
type Shot = { canvas: HTMLCanvasElement; mirrored: boolean };

const OUT_W = 1080;
const OUT_H = 1440;

function stopStream(s: MediaStream | null) {
  s?.getTracks().forEach((t) => t.stop());
}

function grab(video: HTMLVideoElement, mirror: boolean): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = video.videoWidth || 1280;
  c.height = video.videoHeight || 720;
  const ctx = c.getContext("2d");
  if (ctx) {
    if (mirror) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, c.width, c.height);
  }
  return c;
}

function fileToCanvas(file: File): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d")?.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(c);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

/** Draw src into the box with object-fit: cover. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  src: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const s = Math.max(w / src.width, h / src.height);
  const sw = w / s;
  const sh = h / s;
  ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, x, y, w, h);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function composite(main: HTMLCanvasElement, inset: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = OUT_W;
  c.height = OUT_H;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, OUT_W, OUT_H);
  drawCover(ctx, main, 0, 0, OUT_W, OUT_H);
  const iw = Math.round(OUT_W * 0.32);
  const ih = Math.round(iw * (4 / 3));
  const ix = 36;
  const iy = 36;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 24;
  roundRect(ctx, ix - 6, iy - 6, iw + 12, ih + 12, 34);
  ctx.fillStyle = "#000";
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, ix, iy, iw, ih, 28);
  ctx.clip();
  drawCover(ctx, inset, ix, iy, iw, ih);
  ctx.restore();
  return c;
}

/**
 * "Real": a two-sided snapshot. Takes the back camera, flips to the front a
 * beat later, and posts one composite (scene + selfie inset). Devices that
 * can't run both cameras at once (most phones) capture them back to back.
 */
export default function RealPage() {
  const t = useT();
  const router = useRouter();
  const { user, loading } = useAuth();
  const { enqueuePost } = useUploadQueue();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [camCount, setCamCount] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [back, setBack] = useState<Shot | null>(null);
  const [front, setFront] = useState<Shot | null>(null);
  const [swapped, setSwapped] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [followersOnly, setFollowersOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pickBack = useRef<HTMLInputElement>(null);
  const pickFront = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/real");
  }, [loading, user, router]);

  const openCamera = useCallback(async (mode: "environment" | "user") => {
    stopStream(streamRef.current);
    streamRef.current = null;
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: mode }, width: { ideal: 1920 }, height: { ideal: 1440 } },
      audio: false,
    });
    streamRef.current = stream;
    const v = videoRef.current;
    if (v) {
      v.srcObject = stream;
      await v.play().catch(() => undefined);
      if (!v.videoWidth) {
        await new Promise<void>((r) => {
          v.onloadedmetadata = () => r();
          window.setTimeout(r, 1500);
        });
      }
    }
    setFacing(mode);
  }, []);

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase("error");
      setError(t("This browser can't open the camera. Pick two photos instead."));
      return;
    }
    setPhase("starting");
    try {
      await openCamera("environment");
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      setCamCount(devices.filter((d) => d.kind === "videoinput").length || 1);
      setPhase("live");
    } catch {
      setPhase("error");
      setError(t("Camera permission was blocked. Allow camera access or pick two photos instead."));
    }
  }

  useEffect(() => () => stopStream(streamRef.current), []);

  function wait(ms: number) {
    return new Promise((r) => window.setTimeout(r, ms));
  }

  async function shoot() {
    const v = videoRef.current;
    if (!v || phase !== "live") return;
    setPhase("capturing");
    try {
      const firstMirrored = facing === "user";
      const first = grab(v, firstMirrored);
      const otherMode = facing === "environment" ? "user" : "environment";
      if ((camCount ?? 1) > 1) {
        await openCamera(otherMode);
      }
      for (const n of [3, 2, 1]) {
        setCountdown(n);
        await wait(550);
      }
      setCountdown(null);
      const secondMirrored = (camCount ?? 1) > 1 ? otherMode === "user" : true;
      const second = grab(v, secondMirrored);
      stopStream(streamRef.current);
      streamRef.current = null;
      const a: Shot = { canvas: first, mirrored: firstMirrored };
      const b: Shot = { canvas: second, mirrored: secondMirrored };
      // "back" = scene (main), "front" = selfie (inset)
      if (facing === "environment") {
        setBack(a);
        setFront(b);
      } else {
        setBack(b);
        setFront(a);
      }
      setSwapped(false);
      setPhase("review");
    } catch {
      setPhase("error");
      setError(t("Couldn't switch cameras. Try again or pick two photos."));
    }
  }

  async function pickedFiles() {
    const fb = pickBack.current?.files?.[0];
    const ff = pickFront.current?.files?.[0];
    if (!fb || !ff) return;
    try {
      const [b, f] = await Promise.all([fileToCanvas(fb), fileToCanvas(ff)]);
      setBack({ canvas: b, mirrored: false });
      setFront({ canvas: f, mirrored: false });
      setSwapped(false);
      setPhase("review");
    } catch {
      setError(t("Couldn't read those photos."));
    }
  }

  useEffect(() => {
    if (phase !== "review" || !back || !front) return;
    const out = swapped ? composite(front.canvas, back.canvas) : composite(back.canvas, front.canvas);
    let url: string | null = null;
    let alive = true;
    out.toBlob(
      (blob) => {
        if (!blob || !alive) return;
        url = URL.createObjectURL(blob);
        setPreview(url);
      },
      "image/jpeg",
      0.9,
    );
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [phase, back, front, swapped]);

  async function post() {
    if (!back || !front) return;
    const out = swapped ? composite(front.canvas, back.canvas) : composite(back.canvas, front.canvas);
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/jpeg", 0.9));
    if (!blob) {
      toast.error(t("Couldn't prepare your Real"));
      return;
    }
    const file = new File([blob], `real-${Date.now()}.jpg`, { type: "image/jpeg" });
    const previewUrl = URL.createObjectURL(blob);
    enqueuePost({
      file,
      files: [file],
      previewUrl,
      caption: caption.trim() || undefined,
      altText: t("Two-sided Real: scene with a selfie inset"),
      aspectRatio: OUT_W / OUT_H,
      followersOnly,
      alsoOnFeed: true,
    });
    toast.success(t("Posting your Real…"));
    router.push("/");
  }

  function retake() {
    setBack(null);
    setFront(null);
    setPreview(null);
    void start();
  }

  if (loading || !user) return <LoadingScreen />;

  const showVideo = phase === "starting" || phase === "live" || phase === "capturing";

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-black text-white">
      <header className="flex items-center justify-between px-4 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top,0px))]">
        <Link href="/" className="rounded-full px-3 py-1.5 text-sm font-semibold text-white/80 hover:bg-white/10" aria-label={t("Close")}>
          <CloseIcon size={18} aria-hidden />
        </Link>
        <h1 className="inline-flex items-center gap-1.5 text-lg font-bold tracking-tight">
          <BoltIcon size={20} aria-hidden />
          {t("Real")}
        </h1>
        <span className="w-10" />
      </header>

      <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-4">
        <div className="relative aspect-[3/4] w-full max-w-[min(440px,calc((100dvh-260px)*0.75))] overflow-hidden rounded-[28px] bg-zinc-900 ring-1 ring-white/10">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${showVideo ? "" : "hidden"} ${facing === "user" ? "-scale-x-100" : ""}`}
          />
          {phase === "review" && preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt={t("Your Real")} className="h-full w-full object-cover" />
          ) : null}
          {phase === "review" ? (
            <button
              type="button"
              onClick={() => setSwapped((s) => !s)}
              className="absolute left-[3.3%] top-[2.5%] h-[32%] w-[32%] rounded-[22px]"
              aria-label={t("Swap photos")}
              title={t("Swap photos")}
            />
          ) : null}
          {phase === "capturing" && countdown ? (
            <div className="absolute inset-0 grid place-items-center bg-black/30">
              <div className="text-center">
                <p className="text-7xl font-black tabular-nums">{countdown}</p>
                <p className="mt-2 text-sm font-semibold text-white/85">
                  {(camCount ?? 1) > 1 ? t("Now the other camera — smile!") : t("Turn the camera around for the second shot")}
                </p>
              </div>
            </div>
          ) : null}
          {phase === "idle" || phase === "error" ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
              <div className="grid h-20 w-20 place-items-center rounded-full bg-white/10 text-white">
                <BoltIcon size={40} aria-hidden />
              </div>
              <div>
                <p className="text-xl font-bold">{t("Two sides, one moment")}</p>
                <p className="mt-1 text-sm text-white/70">
                  {t("Snap what's in front of you, then yourself. We'll stitch them into one post.")}
                </p>
              </div>
              {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}
              <button type="button" onClick={() => void start()} className="rounded-full bg-white px-6 py-3 text-sm font-bold text-black hover:bg-white/90">
                {t("Open camera")}
              </button>
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-white/70">
                <span>{t("or pick photos:")}</span>
                <label className="cursor-pointer rounded-full border border-white/25 px-3 py-1.5 hover:bg-white/10">
                  {t("Scene")}
                  <input ref={pickBack} type="file" accept="image/*" className="sr-only" onChange={() => void pickedFiles()} />
                </label>
                <label className="cursor-pointer rounded-full border border-white/25 px-3 py-1.5 hover:bg-white/10">
                  {t("Selfie")}
                  <input ref={pickFront} type="file" accept="image/*" className="sr-only" onChange={() => void pickedFiles()} />
                </label>
              </div>
            </div>
          ) : null}
        </div>
        {phase === "live" && camCount === 1 ? (
          <p className="mt-3 max-w-sm text-center text-xs text-white/60">
            {t("This device has one camera, so we'll take two shots in a row.")}
          </p>
        ) : null}
      </main>

      <footer className="px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3">
        {phase === "live" || phase === "capturing" || phase === "starting" ? (
          <div className="flex items-center justify-center gap-8">
            <span className="w-12" />
            <button
              type="button"
              disabled={phase !== "live"}
              onClick={() => void shoot()}
              aria-label={t("Take Real")}
              className="grid h-20 w-20 place-items-center rounded-full border-4 border-white disabled:opacity-50"
            >
              <span className="h-[62px] w-[62px] rounded-full bg-white transition-transform active:scale-90" />
            </button>
            <button
              type="button"
              disabled={phase !== "live"}
              onClick={() => void openCamera(facing === "environment" ? "user" : "environment").catch(() => undefined)}
              aria-label={t("Flip camera")}
              className="grid h-12 w-12 place-items-center rounded-full bg-white/15 text-xl disabled:opacity-40"
            >
              ⟲
            </button>
          </div>
        ) : phase === "review" ? (
          <div className="mx-auto w-full max-w-md space-y-3">
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, 300))}
              placeholder={t("Add a caption…")}
              className="w-full rounded-full border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/50 focus:border-white/50"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-white/80">
                <input type="checkbox" checked={followersOnly} onChange={(e) => setFollowersOnly(e.target.checked)} className="h-4 w-4 accent-white" />
                {t("Followers only")}
              </label>
              <span className="text-[11px] text-white/50">{t("Tap the small photo to swap")}</span>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={retake} className="flex-1 rounded-full border border-white/25 py-3 text-sm font-semibold hover:bg-white/10">
                {t("Retake")}
              </button>
              <button type="button" onClick={() => void post()} className="flex-[2] rounded-full bg-white py-3 text-sm font-bold text-black hover:bg-white/90">
                {t("Post Real")}
              </button>
            </div>
          </div>
        ) : null}
      </footer>
    </div>
  );
}
