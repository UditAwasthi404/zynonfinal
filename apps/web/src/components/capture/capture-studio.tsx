"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useEscapeLayer } from "@/lib/escape-stack";
import { preparePhoto } from "@/lib/photo-prepare";
import type { InstantAudience } from "@/lib/types";
import { Portal } from "@/components/ui/portal";
import { RecipientPicker } from "@/components/ui/recipient-picker";
import {
  BoltIcon,
  CameraIcon,
  CloseIcon,
  ImageIcon,
  StarIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { toast } from "@/components/ui/toaster";

const TIMERS = [3, 5, 10] as const;

type Props = {
  /** "instant": share as instant or send as snap. "snap": send to people. */
  mode: "instant" | "snap";
  /** Snap mode: send straight to this username, skipping the picker. */
  snapTo?: string;
  onClose: () => void;
  onDone?: () => void;
};

/** Full-screen quick capture (webcam or upload) for snaps and instants. */
export function CaptureStudio({ open, ...props }: Props & { open: boolean }) {
  if (!open) return null;
  return (
    <Portal>
      <StudioBody {...props} />
    </Portal>
  );
}

function StudioBody({ mode, snapTo, onClose, onDone }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [caption, setCaption] = useState("");
  const [seconds, setSeconds] = useState<(typeof TIMERS)[number]>(5);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState<"snap" | "instant" | null>(null);

  useEscapeLayer(true, onClose);

  const cameraSupported =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia);
  const noCamera = cameraError || !cameraSupported;

  useEffect(() => {
    if (photo || !cameraSupported) return;
    let cancelled = false;
    let active: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: facing }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        active = s;
        setStream(s);
        setCameraError(false);
      })
      .catch(() => {
        if (!cancelled) setCameraError(true);
      });
    return () => {
      cancelled = true;
      active?.getTracks().forEach((t) => t.stop());
    };
  }, [facing, photo, cameraSupported]);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream, photo]);

  useEffect(() => {
    if (!photo) return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  function takePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d")!;
    if (facing === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (blob) setPhoto({ blob, url: URL.createObjectURL(blob) });
      },
      "image/jpeg",
      0.92,
    );
  }

  function onFile(file: File | undefined) {
    if (!file || !file.type.startsWith("image/")) return;
    setPhoto({ blob: file, url: URL.createObjectURL(file) });
  }

  function retake() {
    setPhoto(null);
    setCaption("");
  }

  async function sendSnap(usernames: string[]) {
    if (!photo || usernames.length === 0) return;
    setBusy("snap");
    try {
      const { url } = await api.uploadSnapMedia(await preparePhoto(photo.blob));
      const res = await api.sendSnap({
        mediaUrl: url,
        text: caption.trim() || undefined,
        durationMs: seconds * 1000,
        usernames,
      });
      if (res.failed.length > 0) {
        toast.error(
          `Couldn't send to ${res.failed.map((u) => `@${u}`).join(", ")}`,
        );
      } else {
        toast.success(
          res.sent === 1 ? "Snap sent" : `Snap sent to ${res.sent} people`,
        );
      }
      onDone?.();
      onClose();
    } finally {
      setBusy(null);
    }
  }

  async function shareInstant(audience: InstantAudience) {
    if (!photo) return;
    setAudienceOpen(false);
    setBusy("instant");
    try {
      const { url } = await api.uploadInstantMedia(
        await preparePhoto(photo.blob),
      );
      await api.createInstant({
        mediaUrl: url,
        caption: caption.trim() || undefined,
        audience,
      });
      toast.success(
        audience === "CLOSE_FRIENDS"
          ? "Instant shared with close friends"
          : "Instant shared with followers",
      );
      onDone?.();
      onClose();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Couldn't share instant",
      );
    } finally {
      setBusy(null);
    }
  }

  function onSnapButton() {
    if (!snapTo) {
      setPickerOpen(true);
      return;
    }
    void sendSnap([snapTo]).catch((err) =>
      toast.error(err instanceof ApiError ? err.message : "Couldn't send snap"),
    );
  }

  const overlayBtn =
    "flex h-10 w-10 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60";
  const pill =
    "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold text-white transition-opacity disabled:opacity-60";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === "instant" ? "Capture an instant" : "Take a snap"}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/90 sm:p-6"
    >
      <div className="relative flex h-full w-full max-w-[480px] flex-col overflow-hidden bg-black sm:h-[min(860px,94dvh)] sm:rounded-[22px]">
        <div className="relative min-h-0 flex-1">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo.url}
              alt="Captured photo"
              className="absolute inset-0 h-full w-full object-cover"
            />
          ) : noCamera ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center text-white">
              <CameraIcon size={44} />
              <p className="text-lg font-semibold">Camera unavailable</p>
              <p className="text-sm text-white/70">
                Allow camera access in your browser, or upload a photo instead.
              </p>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="mt-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black"
              >
                Upload a photo
              </button>
            </div>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={[
                "absolute inset-0 h-full w-full object-cover",
                facing === "user" ? "-scale-x-100" : "",
              ].join(" ")}
            />
          )}

          {photo ? (
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={250}
              placeholder="Add a caption"
              aria-label="Caption"
              className="absolute inset-x-0 top-[45%] bg-black/55 px-4 py-2.5 text-center text-[17px] font-semibold text-white outline-none placeholder:text-white/70"
            />
          ) : null}

          <div className="absolute inset-x-3 top-3 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className={overlayBtn}
              aria-label="Close"
            >
              <CloseIcon size={22} />
            </button>
            <div className="flex gap-2">
              {photo ? (
                <button
                  type="button"
                  onClick={retake}
                  className="h-10 rounded-full bg-black/40 px-4 text-sm font-semibold text-white hover:bg-black/60"
                >
                  Retake
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className={overlayBtn}
                  aria-label="Upload a photo"
                >
                  <ImageIcon size={20} />
                </button>
              )}
            </div>
          </div>

          {!photo && !noCamera ? (
            <div className="absolute inset-x-0 bottom-6 flex items-center justify-center gap-10">
              <span className="h-10 w-10" />
              <button
                type="button"
                onClick={takePhoto}
                disabled={!stream}
                aria-label="Take photo"
                className="h-[72px] w-[72px] rounded-full border-[5px] border-white bg-white/25 transition-transform active:scale-90 disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() =>
                  setFacing((f) => (f === "user" ? "environment" : "user"))
                }
                className={overlayBtn}
                aria-label="Switch camera"
              >
                <CameraIcon size={20} />
              </button>
            </div>
          ) : null}
        </div>

        {photo ? (
          <div className="shrink-0 space-y-3 bg-black px-4 pb-5 pt-3">
            {mode === "snap" ? (
              <div className="flex items-center gap-2 text-white">
                <span className="text-xs font-semibold uppercase tracking-wide text-white/60">
                  View for
                </span>
                {TIMERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSeconds(s)}
                    aria-pressed={seconds === s}
                    className={[
                      "rounded-full px-3 py-1 text-[13px] font-bold",
                      seconds === s
                        ? "bg-[var(--z-accent)] text-white"
                        : "bg-white/15 text-white",
                    ].join(" ")}
                  >
                    {s}s
                  </button>
                ))}
              </div>
            ) : null}

            {audienceOpen ? (
              <div className="space-y-2">
                <p className="text-center text-xs font-semibold uppercase tracking-wide text-white/60">
                  Share instant with
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void shareInstant("FOLLOWERS")}
                    className={`${pill} bg-white/15 hover:bg-white/25`}
                  >
                    <UsersIcon size={18} />
                    All followers
                  </button>
                  <button
                    type="button"
                    onClick={() => void shareInstant("CLOSE_FRIENDS")}
                    className={`${pill} bg-[#1fb141] hover:brightness-110`}
                  >
                    <StarIcon size={18} filled />
                    Close friends
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setAudienceOpen(false)}
                  className="w-full py-1 text-center text-sm text-white/70"
                >
                  Back
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={onSnapButton}
                  className={`${pill} border border-white/30 ${
                    mode === "snap"
                      ? "bg-[var(--z-accent)]"
                      : "bg-white/15 hover:bg-white/25"
                  }`}
                >
                  <CameraIcon size={18} />
                  {busy === "snap"
                    ? "Sending…"
                    : mode === "snap"
                      ? snapTo
                        ? `Send to @${snapTo}`
                        : "Send to"
                      : "Send as snap"}
                </button>
                {mode === "instant" ? (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => setAudienceOpen(true)}
                    className={`${pill} bg-[var(--z-accent)] hover:bg-[var(--z-accent-hover)]`}
                  >
                    <BoltIcon size={16} />
                    {busy === "instant" ? "Sharing…" : "Share as instant"}
                  </button>
                ) : null}
              </div>
            )}
          </div>
        ) : null}

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      <RecipientPicker
        open={pickerOpen}
        title="Send snap to"
        confirmLabel="Send"
        peopleOnly
        layer="story"
        onClose={() => setPickerOpen(false)}
        onConfirm={({ usernames }) => sendSnap(usernames)}
      />
    </div>
  );
}
