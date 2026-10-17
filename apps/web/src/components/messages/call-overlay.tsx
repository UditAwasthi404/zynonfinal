"use client";

import { useEffect, useRef } from "react";
import { Avatar } from "@/components/profile/avatar";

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
};

export function CallOverlay({
  call,
  onAnswer,
  onDecline,
  onEnd,
}: {
  call: CallOverlayState;
  onAnswer?: () => void;
  onDecline?: () => void;
  onEnd?: () => void;
}) {
  const localRef = useRef<HTMLVideoElement | null>(null);
  const remoteRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const ringing = call.status.toUpperCase() === "RINGING";
  const active = call.status.toUpperCase() === "ACTIVE";

  useEffect(() => {
    if (localRef.current && call.localStream) {
      localRef.current.srcObject = call.localStream;
    }
  }, [call.localStream]);

  useEffect(() => {
    if (call.kind === "VIDEO" && remoteRef.current && call.remoteStream) {
      remoteRef.current.srcObject = call.remoteStream;
    }
    if (remoteAudioRef.current && call.remoteStream) {
      remoteAudioRef.current.srcObject = call.remoteStream;
    }
  }, [call.remoteStream, call.kind]);

  // Soft ringtone while incoming / outbound ringing (no media yet for callee).
  useEffect(() => {
    if (!ringing) return;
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
  }, [ringing, call.role]);

  return (
    <div className="fixed inset-0 z-[280] flex flex-col bg-[#0b0d14] text-white">
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center">
        {call.kind === "VIDEO" && active ? (
          <>
            <video
              ref={remoteRef}
              autoPlay
              playsInline
              className="absolute inset-0 h-full w-full object-cover"
            />
            <video
              ref={localRef}
              autoPlay
              playsInline
              muted
              className="absolute bottom-28 right-4 h-36 w-28 rounded-[12px] border border-white/20 object-cover shadow-lg"
            />
          </>
        ) : (
          <div className="flex flex-col items-center gap-4 px-6">
            <Avatar
              src={call.peerAvatar ?? null}
              name={call.peerName}
              size="xl"
              className="!h-28 !w-28 ring-4 ring-white/10"
            />
            <p className="text-2xl font-semibold tracking-tight">
              {call.peerName}
            </p>
            <p className="text-sm text-white/65">
              {ringing
                ? call.role === "caller"
                  ? "Calling…"
                  : "Incoming call…"
                : active
                  ? call.kind === "VIDEO"
                    ? "Video call"
                    : "Audio call"
                  : call.status}
            </p>
          </div>
        )}
        <audio ref={remoteAudioRef} autoPlay />
      </div>

      <div className="flex shrink-0 items-center justify-center gap-6 px-6 pb-10 pt-4">
        {ringing && call.role === "callee" ? (
          <>
            <button
              type="button"
              onClick={onDecline}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--z-danger)] text-white"
              aria-label="Decline"
            >
              <PhoneDownIcon />
            </button>
            <button
              type="button"
              onClick={onAnswer}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--z-success)] text-white"
              aria-label="Answer"
            >
              <PhoneIcon />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onEnd}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--z-danger)] text-white"
            aria-label="End call"
          >
            <PhoneDownIcon />
          </button>
        )}
      </div>
    </div>
  );
}

function PhoneIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1.1-.3 1.2.4 2.5.6 3.8.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.6.6 3.8.1.4 0 .8-.3 1.1L6.6 10.8z" />
    </svg>
  );
}

function PhoneDownIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
      <path d="M12 9c-1.6 0-3.1.3-4.5.8l1.5 1.5c.9-.2 1.9-.3 3-.3 3.9 0 7.3 1.5 9.8 3.9l-1.4 1.4c.1-.4.2-.8.2-1.2 0-.6.4-1 1-1h.4c.6 0 1 .4 1 1 0 1.2-.3 2.4-.8 3.4L3.7 4.7 5.1 3.3 20.7 19l-1.4 1.4-2.3-2.3C15.2 19.3 13.1 20 11 20c-4.4 0-8.2-1.8-10.9-4.7L1.5 14C4.5 11.2 8.1 9.3 12 9z" />
    </svg>
  );
}
