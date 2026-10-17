"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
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

export function useMessagesCall(
  viewerId?: string,
  resolvePeer?: (conversationId: string) => CallPeerInfo | null,
) {
  const [call, setCall] = useState<CallOverlayState | null>(null);
  const handleRef = useRef<WebRtcCallHandle | null>(null);
  const callRef = useRef<CallOverlayState | null>(null);
  callRef.current = call;
  const peerCache = useRef<Record<string, CallPeerInfo>>({});
  const resolvePeerRef = useRef(resolvePeer);
  resolvePeerRef.current = resolvePeer;

  const teardownMedia = useCallback(() => {
    handleRef.current?.close();
    handleRef.current = null;
  }, []);

  const clearCall = useCallback(() => {
    teardownMedia();
    setCall(null);
  }, [teardownMedia]);

  const attachMedia = useCallback(
    async (
      next: CallOverlayState,
      role: "caller" | "callee",
    ) => {
      teardownMedia();
      try {
        const handle = await createWebRtcCall({
          conversationId: next.conversationId,
          callId: next.callId,
          kind: next.kind,
          polite: role === "callee",
        });
        handleRef.current = handle;
        setCall({
          ...next,
          localStream: handle.localStream,
          remoteStream: handle.remoteStream,
        });
      } catch {
        setCall({ ...next, status: "FAILED" });
        window.setTimeout(() => clearCall(), 1500);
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
      if (!viewerId) return;
      rememberPeer(conversationId, peer);
      const created = await api.startCall(conversationId, kind);
      const next: CallOverlayState = {
        conversationId,
        callId: created.id,
        kind,
        status: created.status || "RINGING",
        role: "caller",
        peerName: peer.name,
        peerAvatar: peer.avatarUrl,
      };
      setCall(next);
      await attachMedia(next, "caller");
    },
    [attachMedia, rememberPeer, viewerId],
  );

  const answerCall = useCallback(async () => {
    const current = callRef.current;
    if (!current || current.role !== "callee") return;
    await api.answerCall(current.conversationId, current.callId);
    const next = { ...current, status: "ACTIVE" };
    setCall(next);
    await attachMedia(next, "callee");
  }, [attachMedia]);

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
    } catch {
      /* ignore */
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
      if (!payload?.conversationId || !payload.call) return;
      const status = payload.call.status.toUpperCase();
      if (
        status === "ENDED" ||
        status === "DECLINED" ||
        status === "MISSED" ||
        status === "FAILED"
      ) {
        if (callRef.current?.callId === payload.call.id) clearCall();
        return;
      }

      const existing = callRef.current;
      if (existing && existing.callId === payload.call.id) {
        setCall({ ...existing, status: payload.call.status });
        return;
      }

      // Incoming ring for callee
      if (
        status === "RINGING" &&
        payload.call.initiatorId &&
        payload.call.initiatorId !== viewerId
      ) {
        const resolved =
          peerCache.current[payload.conversationId] ??
          resolvePeerRef.current?.(payload.conversationId) ?? {
            name: "Incoming call",
            avatarUrl: null,
          };
        setCall({
          conversationId: payload.conversationId,
          callId: payload.call.id,
          kind: payload.call.kind === "VIDEO" ? "VIDEO" : "AUDIO",
          status: payload.call.status,
          role: "callee",
          peerName: resolved.name,
          peerAvatar: resolved.avatarUrl,
        });
      } else if (
        status === "ACTIVE" &&
        existing &&
        existing.callId === payload.call.id
      ) {
        setCall({ ...existing, status: "ACTIVE" });
      }
    };

    return onRealtime("call:update", onCallUpdate);
  }, [viewerId, clearCall]);

  useEffect(() => () => teardownMedia(), [teardownMedia]);

  return {
    call,
    startCall,
    answerCall,
    declineCall,
    endCall,
    rememberPeer,
  };
}
