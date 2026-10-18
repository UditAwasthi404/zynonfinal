"use client";

import { Toaster as SonnerToaster, toast as sonnerToast } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-center"
      mobileOffset={{
        bottom: "calc(72px + env(safe-area-inset-bottom, 0px))",
      }}
      offset={16}
      gap={8}
      toastOptions={{
        className: "z-toast",
        style: {
          background: "var(--z-surface)",
          color: "var(--z-text)",
          border: "1px solid var(--z-border)",
          borderRadius: "12px",
          boxShadow: "var(--z-shadow)",
          fontSize: "0.8125rem",
          fontWeight: 500,
          padding: "12px 14px",
        },
      }}
      closeButton
    />
  );
}

export const toast = {
  success(
    message: string,
    opts?: { action?: { label: string; onClick: () => void }; duration?: number },
  ) {
    return sonnerToast.success(message, {
      duration: opts?.duration ?? 4000,
      action: opts?.action
        ? { label: opts.action.label, onClick: opts.action.onClick }
        : undefined,
    });
  },
  error(
    message: string,
    opts?: { action?: { label: string; onClick: () => void } },
  ) {
    return sonnerToast.error(message, {
      duration: Infinity,
      action: opts?.action
        ? { label: opts.action.label, onClick: opts.action.onClick }
        : undefined,
    });
  },
  message(message: string, duration = 4000) {
    return sonnerToast(message, { duration });
  },
  undo(message: string, onUndo: () => void) {
    return sonnerToast(message, {
      duration: 6000,
      action: { label: "Undo", onClick: onUndo },
    });
  },
  copy(message = "Link copied") {
    return sonnerToast.success(message, { duration: 2000 });
  },
};
