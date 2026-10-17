"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { CallOverlayState } from "@/components/messages/call-overlay";
import type { CallPeerInfo } from "@/hooks/use-messages-call";

type MessagesUiContextValue = {
  openCompose: (username?: string) => void;
  openGroup: () => void;
  call: CallOverlayState | null;
  startCall: (
    conversationId: string,
    kind: "AUDIO" | "VIDEO",
    peer: CallPeerInfo,
  ) => Promise<void>;
  answerCall: () => Promise<void>;
  declineCall: () => Promise<void>;
  endCall: () => Promise<void>;
};

const MessagesUiContext = createContext<MessagesUiContextValue | null>(null);

export function MessagesUiProvider({
  value,
  children,
}: {
  value: MessagesUiContextValue;
  children: ReactNode;
}) {
  return (
    <MessagesUiContext.Provider value={value}>
      {children}
    </MessagesUiContext.Provider>
  );
}

export function useMessagesUi() {
  const ctx = useContext(MessagesUiContext);
  if (!ctx) {
    throw new Error("useMessagesUi must be used within MessagesShell");
  }
  return ctx;
}
