"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { onRealtime } from "@/lib/socket";
import {
  createWebRtcCall,
  type WebRtcCallHandle,
} from "@/lib/webrtc-call";
import type { CallOverlayState } from "@/components/messages/call-overlay";

export type CallPeerInfo = {
  name: string;
  avatarUrl?: string | null;
};

/** Start a call; turns the backend's 400 "already in progress" into a clean message. */
async function requestStartCall(conversationId: string, kind: "AUDIO" | "VIDEO") {
  try {
    return await api.startCall(conversationId, kind);
  } catch (err) {
    if (
      err instanceof ApiError &&
      err.status === 400 &&
      /already in progress/i.test(err.message)
    ) {
      throw new ApiError(
        "There's already a call going on in this chat. Try again in a minute.",
        400,
        err.details,
      );
    }
    throw err;
  }
}

export function useMessagesCall(
  viewerId?: string,
  resolvePeer?: (conversationId: string) => CallPeerInfo | null,
) {
  const [call, setCall] = useState<CallOverlayState | null>(null);
  const [micMuted, setMicMutedState] = useState(false);
  const [cameraOff, setCameraOffState] = useState(false);
  const handleRef = useRef<WebRtcCallHandle | null>(null);
  const callRef = useRef<CallOverlayState | null>(null);
  callRef.current = call;
  const peerCache = useRef<Record<string, CallPeerInfo>>({});
  const resolvePeerRef = useRef(resolvePeer);
  resolvePeerRef.current = resolvePeer;
  const viewerIdRef = useRef(viewerId);
  viewerIdRef.current = viewerId;

  const teardownMedia = useCallback(() => {
    handleRef.current?.close();
    handleRef.current = null;
  }, []);

  const clearCall = useCallback(() => {
    teardownMedia();
    setCall(null);
    setMicMutedState(false);
    setCameraOffState(false);
  }, [teardownMedia]);

  const setMicMuted = useCallback((muted: boolean) => {
    handleRef.current?.setMicMuted(muted);
    setMicMutedState(muted);
  }, []);

  const setCameraEnabled = useCallback((enabled: boolean) => {
    handleRef.current?.setCameraEnabled(enabled);
    setCameraOffState(!enabled);
  }, []);

  const flipCamera = useCallback(async () => {
    await handleRef.current?.flipCamera();
    // Force React to re-bind local video after track swap.
    setCall((prev) =>
      prev && prev.localStream
        ? { ...prev, localStream: prev.localStream }
        : prev,
    );
  }, []);

  const resolvePeerInfo = useCallback((conversationId: string): CallPeerInfo => {
    return (
      peerCache.current[conversationId] ??
      resolvePeerRef.current?.(conversationId) ?? {
        name: "Incoming call",
        avatarUrl: null,
      }
    );
  }, []);

  const attachMedia = useCallback(
    async (
      next: CallOverlayState,
      role: "caller" | "callee",
      offerImmediately: boolean,
    ) => {
      teardownMedia();
      try {
        const handle = await createWebRtcCall({
          conversationId: next.conversationId,
          callId: next.callId,
          kind: next.kind,
          polite: role === "callee",
          offerImmediately,
          onRemoteTrack: () => {
            setCall((prev) =>
              prev && prev.callId === next.callId
                ? { ...prev, mediaEpoch: (prev.mediaEpoch ?? 0) + 1 }
                : prev,
            );
          },
        });
        handleRef.current = handle;
        setCall({
          ...next,
          localStream: handle.localStream,
          remoteStream: handle.remoteStream,
          mediaEpoch: 0,
        });
        return handle;
      } catch {
        setCall({ ...next, status: "FAILED" });
        window.setTimeout(() => clearCall(), 1500);
        return null;
      }
    },
    [clearCall, teardownMedia],
  );

  const rememberPeer = useCallback(
    (conversationId: string, info: CallPeerInfo) => {
      peerCache.current[conversationId] = info;
    },
    [],
  );

  const startCall = useCallback(
    async (
      conversationId: string,
      kind: "AUDIO" | "VIDEO",
      peer: CallPeerInfo,
    ) => {
      if (!viewerIdRef.current) return;
      rememberPeer(conversationId, peer);
      const created = await requestStartCall(conversationId, kind);
      const next: CallOverlayState = {
        conversationId,
        callId: created.id,
        kind,
        status: created.status || "RINGING",
        role: "caller",
        peerName: peer.name,
        peerAvatar: peer.avatarUrl,
      };
      // Preview local camera/mic while ringing; offer only after ACTIVE.
      setCall(next);
      await attachMedia(next, "caller", false);
    },
    [attachMedia, rememberPeer],
  );

  const answerCall = useCallback(async () => {
    const current = callRef.current;
    if (!current || current.role !== "callee") return;
    // Create PC first so we can accept the caller's offer, then mark ACTIVE.
    const next = {
      ...current,
      status: "ACTIVE",
      connectedAt: Date.now(),
    };
    setCall(next);
    const handle = await attachMedia(next, "callee", false);
    try {
      await api.answerCall(current.conversationId, current.callId);
    } catch {
      handle?.close();
      clearCall();
      throw new Error("Could not answer call");
    }
  }, [attachMedia, clearCall]);

  const declineCall = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    try {
      await api.declineCall(current.conversationId, current.callId);
    } catch {
      /* ignore */
    }
    clearCall();
  }, [clearCall]);

  const endCall = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    try {
      await api.endCall(current.conversationId, current.callId);
    } catch (err) {
      // 400 "Call already ended" (peer hung up first) counts as success.
      if (
        !(err instanceof ApiError && err.status === 400) &&
        process.env.NODE_ENV === "development"
      ) {
        console.warn("[call] end failed", err);
      }
    }
    clearCall();
  }, [clearCall]);

  useEffect(() => {
    if (!viewerId) return;

    const onCallUpdate = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        call?: {
          id: string;
          kind?: "AUDIO" | "VIDEO";
          status: string;
          initiatorId?: string;
        };
      };
      if (!payload?.conversationId || !payload.call?.id) return;
      const me = viewerIdRef.current;
      const status = String(payload.call.status || "").toUpperCase();
      const callId = payload.call.id;
      const initiatorId = payload.call.initiatorId;
      const existing = callRef.current;

      if (
        status === "ENDED" ||
        status === "DECLINED" ||
        status === "MISSED" ||
        status === "FAILED"
      ) {
        if (existing?.callId === callId) clearCall();
        return;
      }

      if (status === "ACTIVE") {
        if (existing?.callId === callId) {
          setCall((prev) =>
            prev && prev.callId === callId
              ? {
                  ...prev,
                  status: payload.call!.status,
                  connectedAt: prev.connectedAt ?? Date.now(),
                }
              : prev,
          );
          // Caller: fire offer now that callee is answering / PC is up.
          if (existing.role === "caller") {
            window.setTimeout(() => {
              void handleRef.current?.startOffering();
            }, 250);
          }
        }
        return;
      }

      if (status === "RINGING") {
        // Already showing this call
        if (existing?.callId === callId) {
          setCall((prev) =>
            prev && prev.callId === callId
              ? { ...prev, status: payload.call!.status }
              : prev,
          );
          return;
        }
        // Outbound call we already started locally
        if (existing?.role === "caller" && existing.callId === callId) {
          return;
        }
        // Incoming: anyone who didn't initiate
        if (initiatorId && me && initiatorId === me) {
          return;
        }
        if (existing && existing.status.toUpperCase() === "ACTIVE") {
          return;
        }
        const peer = resolvePeerInfo(payload.conversationId);
        setCall({
          conversationId: payload.conversationId,
          callId,
          kind: payload.call.kind === "VIDEO" ? "VIDEO" : "AUDIO",
          status: payload.call.status,
          role: "callee",
          peerName: peer.name,
          peerAvatar: peer.avatarUrl,
        });
        try {
          if (
            typeof Notification !== "undefined" &&
            Notification.permission === "granted" &&
            document.visibilityState === "hidden"
          ) {
            new Notification("Incoming call", {
              body: peer.name,
              tag: `call-${callId}`,
            });
          }
        } catch {
          /* ignore */
        }
        // Enrich peer name if inbox wasn't loaded (e.g. user on feed).
        if (peer.name === "Incoming call") {
          void api
            .getConversation(payload.conversationId, { markRead: false })
            .then((thread) => {
              const name =
                thread.kind === "GROUP"
                  ? thread.title || "Group"
                  : thread.otherUser?.fullName?.trim() ||
                    thread.otherUser?.username ||
                    "Incoming call";
              const avatarUrl =
                thread.kind === "GROUP"
                  ? thread.members?.[0]?.avatarUrl ?? null
                  : thread.otherUser?.avatarUrl ?? null;
              peerCache.current[payload.conversationId!] = { name, avatarUrl };
              setCall((prev) =>
                prev && prev.callId === callId
                  ? { ...prev, peerName: name, peerAvatar: avatarUrl }
                  : prev,
              );
            })
            .catch(() => undefined);
        }
      }
    };

    return onRealtime("call:update", onCallUpdate);
  }, [viewerId, clearCall, resolvePeerInfo]);

  useEffect(() => () => teardownMedia(), [teardownMedia]);

  return {
    call,
    micMuted,
    cameraOff,
    startCall,
    answerCall,
    declineCall,
    endCall,
    rememberPeer,
    setMicMuted,
    setCameraEnabled,
    flipCamera,
  };
}
