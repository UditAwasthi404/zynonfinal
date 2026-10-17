import { getRealtimeSocket } from "@/lib/socket";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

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
  close: () => void;
};

function emitSignal(
  conversationId: string,
  callId: string,
  signal: CallSignal,
) {
  const sock = getRealtimeSocket();
  if (!sock?.connected) return;
  sock.emit("call:signal", { conversationId, callId, signal });
}

export async function createWebRtcCall(opts: {
  conversationId: string;
  callId: string;
  kind: "AUDIO" | "VIDEO";
  /** Callee = polite (answer offers). Caller = impolite (creates offers). */
  polite: boolean;
  /** If false, caller waits for startOffering() after call becomes ACTIVE. */
  offerImmediately?: boolean;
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
    for (const track of ev.streams[0]?.getTracks() ?? [ev.track]) {
      if (![...remoteStream.getTracks()].some((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
      }
    }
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

  const sock = getRealtimeSocket();
  sock?.on("call:signal", onSignal);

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

  return {
    localStream,
    remoteStream,
    pc,
    startOffering,
    close: () => {
      sock?.off("call:signal", onSignal);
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
