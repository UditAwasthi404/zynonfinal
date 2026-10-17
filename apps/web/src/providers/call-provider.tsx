"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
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
  startCall: (
    conversationId: string,
    kind: "AUDIO" | "VIDEO",
    peer: CallPeerInfo,
  ) => Promise<void>;
  answerCall: () => Promise<void>;
  declineCall: () => Promise<void>;
  endCall: () => Promise<void>;
  rememberPeer: (conversationId: string, info: CallPeerInfo) => void;
};

const CallContext = createContext<CallContextValue | null>(null);

export function CallProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  const resolvePeer = useCallback((_conversationId: string) => {
    // Inbox may not be loaded on feed/home; overlay falls back to "Incoming call".
    return null;
  }, []);

  const {
    call,
    startCall,
    answerCall,
    declineCall,
    endCall,
    rememberPeer,
  } = useMessagesCall(user?.id, resolvePeer);

  const value = useMemo(
    () => ({
      call,
      startCall,
      answerCall,
      declineCall,
      endCall,
      rememberPeer,
    }),
    [call, startCall, answerCall, declineCall, endCall, rememberPeer],
  );

  return (
    <CallContext.Provider value={value}>
      {children}
      {user && call ? (
        <CallOverlay
          call={call}
          onAnswer={() => void answerCall()}
          onDecline={() => void declineCall()}
          onEnd={() => void endCall()}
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
