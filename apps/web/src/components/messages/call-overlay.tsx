"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Avatar } from "@/components/profile/avatar";
import { mediaUrl } from "@/lib/media-url";

export type CallOverlayState = {
  conversationId: string;
  callId: string;
  kind: "AUDIO" | "VIDEO";
  status: string;
  role: "caller" | "callee";
  peerName: string;
  peerAvatar?: string | null;
  localStream?: MediaStream | null;
  remoteStream?: MediaStream | null;
  /** Epoch ms when the call became ACTIVE (for duration timer). */
  connectedAt?: number;
  /** Bumps when remote tracks arrive (same MediaStream reference). */
  mediaEpoch?: number;
};

type CallOverlayProps = {
  call: CallOverlayState;
  minimized?: boolean;
  micMuted?: boolean;
  cameraOff?: boolean;
  onAnswer?: () => void;
  onDecline?: () => void;
  onEnd?: () => void;
  onMinimize?: () => void;
  onExpand?: () => void;
  onToggleMute?: () => void;
  onToggleCamera?: () => void;
  onFlipCamera?: () => void;
};

function formatDuration(totalSec: number) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function CallOverlay({
  call,
  minimized = false,
  micMuted = false,
  cameraOff = false,
  onAnswer,
  onDecline,
  onEnd,
  onMinimize,
  onExpand,
  onToggleMute,
  onToggleCamera,
  onFlipCamera,
}: CallOverlayProps) {
  const mainRef = useRef<HTMLVideoElement | null>(null);
  const pipRef = useRef<HTMLVideoElement | null>(null);
  const bubbleRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const [swapped, setSwapped] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [speakerOn, setSpeakerOn] = useState(true);

  const status = call.status.toUpperCase();
  const ringing = status === "RINGING";
  const active = status === "ACTIVE";
  const connecting =
    active &&
    !(call.remoteStream?.getAudioTracks().length ||
      call.remoteStream?.getVideoTracks().length);
  const isVideo = call.kind === "VIDEO";
  const showVideoStage =
    isVideo &&
    (active || (ringing && call.role === "caller" && !!call.localStream));
  const peerPhoto = mediaUrl(call.peerAvatar);
  const remoteHasVideo = !!call.remoteStream?.getVideoTracks().some((t) => t.enabled !== false && t.readyState !== "ended");

  useEffect(() => {
    if (!active || !call.connectedAt) {
      setElapsed(0);
      return;
    }
    const tick = () =>
      setElapsed(
        Math.max(0, Math.floor((Date.now() - call.connectedAt!) / 1000)),
      );
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [active, call.connectedAt]);

  useEffect(() => {
    const bind = (el: HTMLVideoElement | null, stream?: MediaStream | null) => {
      if (!el) return;
      if (el.srcObject !== stream) el.srcObject = stream ?? null;
    };
    const local = call.localStream ?? null;
    const remote = call.remoteStream ?? null;

    if (minimized) {
      bind(
        bubbleRef.current,
        isVideo && active && remoteHasVideo ? remote : local,
      );
      return;
    }

    if (ringing && call.role === "caller") {
      bind(mainRef.current, local);
      return;
    }

    if (swapped && active && isVideo) {
      bind(mainRef.current, local);
      bind(pipRef.current, remote);
    } else {
      bind(mainRef.current, remote ?? local);
      bind(pipRef.current, local);
    }
  }, [
    call.localStream,
    call.remoteStream,
    call.role,
    swapped,
    active,
    ringing,
    isVideo,
    minimized,
    remoteHasVideo,
    call.mediaEpoch,
  ]);

  useEffect(() => {
    if (remoteAudioRef.current && call.remoteStream) {
      remoteAudioRef.current.srcObject = call.remoteStream;
      remoteAudioRef.current.muted = !speakerOn;
    }
  }, [call.remoteStream, speakerOn]);

  // Soft ringtone while incoming / outbound ringing.
  useEffect(() => {
    if (!ringing || minimized) return;
    let ctx: AudioContext | null = null;
    let timer: number | undefined;
    let stopped = false;
    try {
      ctx = new AudioContext();
      const beep = () => {
        if (stopped || !ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = call.role === "callee" ? 880 : 660;
        gain.gain.value = 0.04;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
      };
      beep();
      timer = window.setInterval(beep, 1400);
    } catch {
      /* autoplay / AudioContext may be blocked */
    }
    return () => {
      stopped = true;
      if (timer) window.clearInterval(timer);
      void ctx?.close();
    };
  }, [ringing, call.role, minimized]);

  const statusLabel = useMemo(() => {
    if (ringing) {
      if (call.role === "caller") return "Calling…";
      return isVideo ? "Incoming video call…" : "Incoming audio call…";
    }
    if (active) {
      if (connecting) return "Connecting…";
      return formatDuration(elapsed);
    }
    if (status === "FAILED") return "Call failed";
    return call.status;
  }, [ringing, call.role, call.status, isVideo, active, connecting, elapsed, status]);

  if (minimized) {
    const showBubbleVideo =
      isVideo &&
      ((active && remoteHasVideo) || (!!call.localStream && !cameraOff));
    return (
      <button
        type="button"
        onClick={onExpand}
        className="fixed bottom-20 right-4 z-[280] flex w-[132px] flex-col overflow-hidden rounded-[16px] border border-white/15 bg-black shadow-[0_12px_40px_rgba(0,0,0,0.55)] ring-1 ring-black/40 sm:bottom-6"
        aria-label={`Expand call with ${call.peerName}`}
      >
        <div className="relative aspect-[3/4] w-full bg-[#0a0a0a]">
          {showBubbleVideo ? (
            <video
              ref={bubbleRef}
              autoPlay
              playsInline
              muted
              className={[
                "absolute inset-0 h-full w-full object-cover",
                !(active && remoteHasVideo) ? "-scale-x-100" : "",
              ].join(" ")}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 bg-[#111] px-2">
              <Avatar
                src={call.peerAvatar ?? null}
                name={call.peerName}
                size="md"
                className="!h-12 !w-12 ring-0"
              />
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-2 pt-6">
            <p className="truncate text-left text-[11px] font-semibold text-white">
              {call.peerName}
            </p>
            <p className="text-left text-[10px] text-white/70">
              {active ? formatDuration(elapsed) : statusLabel}
            </p>
          </div>
        </div>
        <audio ref={remoteAudioRef} autoPlay />
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-[280] flex flex-col bg-black text-white">
      {/* Stage */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {showVideoStage ? (
          <>
            <video
              ref={mainRef}
              autoPlay
              playsInline
              muted={!active || swapped}
              className={[
                "absolute inset-0 h-full w-full object-cover",
                (!active || swapped) && !cameraOff ? "-scale-x-100" : "",
              ].join(" ")}
            />

            {/* Avatar fallback when remote video missing or local shown with cam off */}
            {active &&
            ((!remoteHasVideo && !swapped) || (swapped && cameraOff)) ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0a0a0a]">
                <Avatar
                  src={call.peerAvatar ?? null}
                  name={call.peerName}
                  size="xl"
                  className="!h-28 !w-28 ring-0"
                />
              </div>
            ) : null}

            {/* Local PiP — Instagram corner tile */}
            {active && call.localStream ? (
              <button
                type="button"
                onClick={() => setSwapped((v) => !v)}
                className="absolute bottom-[7.5rem] right-3 z-10 h-[148px] w-[110px] overflow-hidden rounded-[14px] border border-white/25 bg-[#1a1a1a] shadow-[0_8px_28px_rgba(0,0,0,0.45)] sm:bottom-32 sm:right-5 sm:h-[168px] sm:w-[126px]"
                aria-label="Swap camera views"
              >
                {cameraOff && !swapped ? (
                  <div className="flex h-full items-center justify-center bg-[#1c1c1c] text-[11px] font-medium text-white/60">
                    Camera off
                  </div>
                ) : (
                  <video
                    ref={pipRef}
                    autoPlay
                    playsInline
                    muted
                    className={[
                      "h-full w-full object-cover",
                      swapped ? "" : "-scale-x-100",
                    ].join(" ")}
                  />
                )}
              </button>
            ) : null}
          </>
        ) : (
          /* Audio / incoming ring stage — blurred peer photo + large avatar */
          <div className="absolute inset-0 overflow-hidden bg-[#0a0a0a]">
            {peerPhoto ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={peerPhoto}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl"
                />
                <div className="absolute inset-0 bg-black/55" />
              </>
            ) : (
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,#2a2a2a_0%,#0a0a0a_70%)]" />
            )}
            <div className="relative z-[1] flex h-full flex-col items-center justify-center gap-5 px-6">
              <div
                className={[
                  "rounded-full p-[3px]",
                  ringing ? "animate-pulse ring-2 ring-white/25" : "",
                ].join(" ")}
              >
                <Avatar
                  src={call.peerAvatar ?? null}
                  name={call.peerName}
                  size="xl"
                  className="!h-[120px] !w-[120px] ring-0 sm:!h-[140px] sm:!w-[140px]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Top chrome */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/55 via-black/20 to-transparent px-3 pb-16 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="pointer-events-auto flex items-start justify-between gap-3">
            {active || (ringing && call.role === "caller") ? (
              <button
                type="button"
                onClick={onMinimize}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md transition hover:bg-black/50"
                aria-label="Minimize call"
              >
                <ChevronDownIcon />
              </button>
            ) : (
              <span className="h-10 w-10" />
            )}
            <div className="min-w-0 flex-1 pt-1.5 text-center">
              <p className="truncate text-[17px] font-semibold tracking-tight drop-shadow">
                {call.peerName}
              </p>
              <p className="mt-0.5 text-[13px] font-medium text-white/75 drop-shadow">
                {statusLabel}
              </p>
            </div>
            <span className="h-10 w-10" />
          </div>
        </div>

        <audio ref={remoteAudioRef} autoPlay />
      </div>

      {/* Bottom controls — Instagram-style frosted circles */}
      <div className="relative z-20 shrink-0 bg-gradient-to-t from-black via-black/80 to-transparent px-5 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-8">
        {ringing && call.role === "callee" ? (
          <div className="mx-auto flex max-w-sm items-end justify-around gap-4">
            <ControlButton
              label="Decline"
              tone="danger"
              onClick={onDecline}
              size="lg"
            >
              <PhoneDownIcon />
            </ControlButton>
            <ControlButton
              label="Accept"
              tone="success"
              onClick={onAnswer}
              size="lg"
            >
              {isVideo ? <VideoIcon /> : <PhoneIcon />}
            </ControlButton>
          </div>
        ) : (
          <div className="mx-auto flex max-w-md items-end justify-center gap-4 sm:gap-5">
            <ControlButton
              label={micMuted ? "Unmute" : "Mute"}
              tone={micMuted ? "active" : "neutral"}
              onClick={onToggleMute}
            >
              {micMuted ? <MicOffIcon /> : <MicIcon />}
            </ControlButton>

            {isVideo ? (
              <>
                <ControlButton
                  label={cameraOff ? "Camera on" : "Camera off"}
                  tone={cameraOff ? "active" : "neutral"}
                  onClick={onToggleCamera}
                >
                  {cameraOff ? <CameraOffIcon /> : <CameraIcon />}
                </ControlButton>
                <ControlButton
                  label="Flip"
                  tone="neutral"
                  onClick={onFlipCamera}
                  disabled={!call.localStream || cameraOff}
                >
                  <FlipIcon />
                </ControlButton>
              </>
            ) : (
              <ControlButton
                label={speakerOn ? "Speaker" : "Earpiece"}
                tone={speakerOn ? "active" : "neutral"}
                onClick={() => setSpeakerOn((v) => !v)}
              >
                {speakerOn ? <SpeakerIcon /> : <SpeakerOffIcon />}
              </ControlButton>
            )}

            <ControlButton label="End" tone="danger" onClick={onEnd} size="lg">
              <PhoneDownIcon />
            </ControlButton>
          </div>
        )}
      </div>
    </div>
  );
}

function ControlButton({
  children,
  label,
  onClick,
  tone,
  size = "md",
  disabled,
}: {
  children: ReactNode;
  label: string;
  onClick?: () => void;
  tone: "neutral" | "active" | "danger" | "success";
  size?: "md" | "lg";
  disabled?: boolean;
}) {
  const dim = size === "lg" ? "h-[68px] w-[68px]" : "h-[56px] w-[56px]";
  const toneClass =
    tone === "danger"
      ? "bg-[#ed4956] text-white"
      : tone === "success"
        ? "bg-[#31c452] text-white"
        : tone === "active"
          ? "bg-white text-black"
          : "bg-white/15 text-white backdrop-blur-md";

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        className={[
          "flex items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40",
          dim,
          toneClass,
        ].join(" ")}
      >
        {children}
      </button>
      <span className="text-[11px] font-medium text-white/70">{label}</span>
    </div>
  );
}

function ChevronDownIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
      <path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.3 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1L6.6 10.8z" />
    </svg>
  );
}

function PhoneDownIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
      <path d="M12 9c-4.4 0-8.4 1.5-11.3 4.1l1.4 1.4C4.6 12.2 8.1 11 12 11s7.4 1.2 9.9 3.5l1.4-1.4C20.4 10.5 16.4 9 12 9z" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M12 14a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2z" />
    </svg>
  );
}

function MicOffIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M19 11h-1.7c0 .4-.1.8-.2 1.2l1.4 1.4A6.9 6.9 0 0 0 19 11zm-5.4 3.9L12 13.3V14a1.5 1.5 0 0 1-1.4-1l-1.5 1.5A3.5 3.5 0 0 0 12 16c.7 0 1.3-.2 1.9-.5l-.3-.6zM4.3 3 3 4.3l5.1 5.1V11a3.9 3.9 0 0 0 .6 2.1l1.5-1.5A1.5 1.5 0 0 1 9 11V9.4l8.7 8.7 1.3-1.3L4.3 3zM12 4a2 2 0 0 1 2 2v3.2l2 2V6a4 4 0 0 0-7.7-1.5l1.5 1.5A2 2 0 0 1 12 4z" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M17 10.5V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3.5l4 3.5V7l-4 3.5z" />
    </svg>
  );
}

function CameraOffIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M3.3 2 2 3.3l2.1 2.1A2 2 0 0 0 3 7v10a2 2 0 0 0 2 2h10c.3 0 .6-.1.9-.2L20.7 22 22 20.7 3.3 2zM5 17V7h1.2l10 10H5zm14.5-2.1-2.5-2.5V10.5l4-3.5v10l-1.5-1.6zM15 7H9.8l2 2H15V7z" />
    </svg>
  );
}

function FlipIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M16 4h4v4M8 20H4v-4M20 8A8 8 0 0 0 7.2 5.2M4 16a8 8 0 0 0 12.8 2.8" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor">
      <path d="M17 10.5V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3.5l4 3.5V7l-4 3.5z" />
    </svg>
  );
}

function SpeakerIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8.1v7.8A4.5 4.5 0 0 0 16.5 12zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" />
    </svg>
  );
}

function SpeakerOffIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M16.5 12A4.5 4.5 0 0 0 14 8.1v2.2l2.5 2.5c0-.3 0-.5 0-.8zM19 12c0 .9-.2 1.8-.5 2.6l1.5 1.5A8.9 8.9 0 0 0 21 12a9 9 0 0 0-7-8.8v2.1A7 7 0 0 1 19 12zM4.3 3 3 4.3 7.7 9H3v6h4l5 5v-6.7l4.5 4.5c-.7.5-1.5.9-2.3 1.1v2.1a8.9 8.9 0 0 0 4.1-1.9L19.7 22 21 20.7 4.3 3zM12 4 9.9 6.1 12 8.2V4z" />
    </svg>
  );
}
