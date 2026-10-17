"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { CallOverlay } from "@/components/messages/call-overlay";
import {
  useMessagesCall,
  type CallPeerInfo,
} from "@/hooks/use-messages-call";
import type { CallOverlayState } from "@/components/messages/call-overlay";
import { useAuth } from "@/providers/auth-provider";

type CallContextValue = {
  call: CallOverlayState | null;
  minimized: boolean;
  startCall: (
    conversationId: string,
    kind: "AUDIO" | "VIDEO",
    peer: CallPeerInfo,
  ) => Promise<void>;
  answerCall: () => Promise<void>;
  declineCall: () => Promise<void>;
  endCall: () => Promise<void>;
  rememberPeer: (conversationId: string, info: CallPeerInfo) => void;
  minimizeCall: () => void;
  expandCall: () => void;
};

const CallContext = createContext<CallContextValue | null>(null);

export function CallProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [minimized, setMinimized] = useState(false);

  const resolvePeer = useCallback((_conversationId: string) => {
    // Inbox may not be loaded on feed/home; overlay falls back to "Incoming call".
    return null;
  }, []);

  const {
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
  } = useMessagesCall(user?.id, resolvePeer);

  useEffect(() => {
    if (!call) setMinimized(false);
  }, [call]);

  // Incoming rings always expand so the user sees Accept / Decline.
  useEffect(() => {
    if (
      call &&
      call.role === "callee" &&
      call.status.toUpperCase() === "RINGING"
    ) {
      setMinimized(false);
    }
  }, [call]);

  const value = useMemo(
    () => ({
      call,
      minimized,
      startCall,
      answerCall,
      declineCall,
      endCall,
      rememberPeer,
      minimizeCall: () => setMinimized(true),
      expandCall: () => setMinimized(false),
    }),
    [call, minimized, startCall, answerCall, declineCall, endCall, rememberPeer],
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      {user && call ? (
        <CallOverlay
          call={call}
          minimized={minimized}
          micMuted={micMuted}
          cameraOff={cameraOff}
          onAnswer={() => void answerCall()}
          onDecline={() => void declineCall()}
          onEnd={() => void endCall()}
          onMinimize={() => setMinimized(true)}
          onExpand={() => setMinimized(false)}
          onToggleMute={() => setMicMuted(!micMuted)}
          onToggleCamera={() => setCameraEnabled(cameraOff)}
          onFlipCamera={() => void flipCamera()}
        />
      ) : null}
    </CallContext.Provider>
  );
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error("useCall must be used within CallProvider");
  }
  return ctx;
}
