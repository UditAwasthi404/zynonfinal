import { getRealtimeSocket, onRealtime, sendCallSignal } from "@/lib/socket";

/** Google STUN + optional TURN (needed on many mobile / campus networks). */
function buildIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ];
  // Literal env reads so Next inlines them at build time.
  const turnUrl = process.env.NEXT_PUBLIC_TURN_URL?.trim();
  if (turnUrl) {
    const urls = turnUrl
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    const username = process.env.NEXT_PUBLIC_TURN_USERNAME?.trim();
    const credential = process.env.NEXT_PUBLIC_TURN_CREDENTIAL?.trim();
    servers.push({
      urls,
      ...(username ? { username } : {}),
      ...(credential ? { credential } : {}),
    });
  }
  return servers;
}

const ICE_SERVERS: RTCIceServer[] = buildIceServers();

export type CallSignal = {
  type: "offer" | "answer" | "ice";
  sdp?: string;
  candidate?: RTCIceCandidateInit | null;
};

export type WebRtcCallHandle = {
  localStream: MediaStream;
  remoteStream: MediaStream;
  pc: RTCPeerConnection;
  /** Caller should invoke once the call is ACTIVE so the callee’s PC exists. */
  startOffering: () => Promise<void>;
  setMicMuted: (muted: boolean) => void;
  setCameraEnabled: (enabled: boolean) => void;
  flipCamera: () => Promise<void>;
  close: () => void;
};

function emitSignal(
  conversationId: string,
  callId: string,
  signal: CallSignal,
) {
  sendCallSignal(conversationId, callId, signal as Record<string, unknown>);
}

export async function createWebRtcCall(opts: {
  conversationId: string;
  callId: string;
  kind: "AUDIO" | "VIDEO";
  /** Callee = polite (answer offers). Caller = impolite (creates offers). */
  polite: boolean;
  /** If false, caller waits for startOffering() after call becomes ACTIVE. */
  offerImmediately?: boolean;
  /** Fired when a remote media track is attached (same MediaStream instance). */
  onRemoteTrack?: () => void;
}): Promise<WebRtcCallHandle> {
  const localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: opts.kind === "VIDEO",
  });

  const remoteStream = new MediaStream();
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

  for (const track of localStream.getTracks()) {
    pc.addTrack(track, localStream);
  }

  pc.ontrack = (ev) => {
    let added = false;
    for (const track of ev.streams[0]?.getTracks() ?? [ev.track]) {
      if (![...remoteStream.getTracks()].some((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
        added = true;
      }
    }
    if (added) opts.onRemoteTrack?.();
  };

  pc.onicecandidate = (ev) => {
    emitSignal(opts.conversationId, opts.callId, {
      type: "ice",
      candidate: ev.candidate ? ev.candidate.toJSON() : null,
    });
  };

  let makingOffer = false;
  let ignoreOffer = false;
  const pendingIce: RTCIceCandidateInit[] = [];

  async function handleSignal(signal: CallSignal) {
    try {
      if (signal.type === "offer" && signal.sdp) {
        const offerCollision =
          makingOffer || pc.signalingState !== "stable";
        ignoreOffer = !opts.polite && offerCollision;
        if (ignoreOffer) return;
        await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        emitSignal(opts.conversationId, opts.callId, {
          type: "answer",
          sdp: pc.localDescription?.sdp,
        });
        for (const c of pendingIce.splice(0)) {
          try {
            await pc.addIceCandidate(c);
          } catch {
            /* ignore */
          }
        }
      } else if (signal.type === "answer" && signal.sdp) {
        if (pc.signalingState === "have-local-offer") {
          await pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
        }
      } else if (signal.type === "ice") {
        if (!signal.candidate) return;
        if (!pc.remoteDescription) {
          pendingIce.push(signal.candidate);
          return;
        }
        try {
          await pc.addIceCandidate(signal.candidate);
        } catch {
          if (!ignoreOffer) {
            /* remote may have closed */
          }
        }
      }
    } catch {
      /* peer may have torn down */
    }
  }

  const onSignal = (...args: unknown[]) => {
    const payload = args[0] as {
      callId?: string;
      signal?: CallSignal;
    };
    if (payload?.callId !== opts.callId || !payload.signal) return;
    void handleSignal(payload.signal);
  };

  const offSignal = onRealtime("call:signal", onSignal);
  getRealtimeSocket()?.connect();

  async function startOffering() {
    if (opts.polite) return;
    if (pc.signalingState !== "stable") return;
    try {
      makingOffer = true;
      await pc.setLocalDescription(await pc.createOffer());
      emitSignal(opts.conversationId, opts.callId, {
        type: "offer",
        sdp: pc.localDescription?.sdp,
      });
    } finally {
      makingOffer = false;
    }
  }

  if (!opts.polite && opts.offerImmediately) {
    await startOffering();
  }

  function setMicMuted(muted: boolean) {
    for (const track of localStream.getAudioTracks()) {
      track.enabled = !muted;
    }
  }

  function setCameraEnabled(enabled: boolean) {
    for (const track of localStream.getVideoTracks()) {
      track.enabled = enabled;
    }
  }

  async function flipCamera() {
    if (opts.kind !== "VIDEO") return;
    const current = localStream.getVideoTracks()[0];
    if (!current) return;
    const facing = current.getSettings().facingMode;
    const nextFacing = facing === "environment" ? "user" : "environment";
    let replacement: MediaStream;
    try {
      replacement = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: nextFacing } },
      });
    } catch {
      try {
        replacement = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: true,
        });
      } catch {
        return;
      }
    }
    const nextTrack = replacement.getVideoTracks()[0];
    if (!nextTrack) {
      for (const t of replacement.getTracks()) t.stop();
      return;
    }
    const sender = pc.getSenders().find((s) => s.track?.kind === "video");
    if (sender) {
      await sender.replaceTrack(nextTrack);
    }
    localStream.removeTrack(current);
    localStream.addTrack(nextTrack);
    current.stop();
  }

  return {
    localStream,
    remoteStream,
    pc,
    startOffering,
    setMicMuted,
    setCameraEnabled,
    flipCamera,
    close: () => {
      offSignal();
      for (const t of localStream.getTracks()) t.stop();
      for (const t of remoteStream.getTracks()) t.stop();
      try {
        pc.close();
      } catch {
        /* ignore */
      }
    },
  };
}
