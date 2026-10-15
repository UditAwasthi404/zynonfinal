"use client";

import { createContext, useContext, type ReactNode } from "react";

type MessagesUiContextValue = {
  openCompose: (username?: string) => void;
  openGroup: () => void;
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
