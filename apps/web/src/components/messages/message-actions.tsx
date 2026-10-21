"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { LocalMessage } from "./message-list";
import { useEscapeLayer } from "@/lib/escape-stack";

export const REACTIONS = ["❤️", "😂", "😮", "😢", "😡", "👍"];

export function MessageActionsSheet({
  message,
  onClose,
  onReact,
  onReply,
  onCopy,
  onUnsend,
  onForward,
  onInfo,
}: {
  message: LocalMessage;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy?: () => void;
  onUnsend?: () => void;
  onForward?: () => void;
  onInfo?: () => void;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  useEscapeLayer(true, onClose);

  if (!mounted) return null;

  const own = message.isOwn;
  const text = message.decryptedText ?? message.text;
  const canForward =
    message.type !== "SNAP" &&
    message.type !== "SYSTEM" &&
    message.type !== "CALL" &&
    !message.pending &&
    !message.failed;

  return createPortal(
    <div className="fixed inset-0 z-[240] flex items-end justify-center sm:items-center sm:p-4">
      <button
        type="button"
        className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-sm overflow-hidden rounded-t-[20px] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] sm:rounded-[16px]">
        <div className="flex justify-center gap-1 border-b border-[var(--z-border)] px-3 py-3">
          {REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="flex h-11 w-11 items-center justify-center rounded-full text-xl hover:bg-[var(--z-hover)]"
              onClick={() => {
                onReact(emoji);
                onClose();
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-center text-[15px] font-semibold hover:bg-[var(--z-hover)]"
          onClick={() => {
            onReply();
            onClose();
          }}
        >
          Reply
        </button>
        {text ? (
          <button
            type="button"
            className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-center text-[15px] font-semibold hover:bg-[var(--z-hover)]"
            onClick={() => {
              onCopy?.();
              onClose();
            }}
          >
            Copy
          </button>
        ) : null}
        {canForward ? (
          <button
            type="button"
            className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-center text-[15px] font-semibold hover:bg-[var(--z-hover)]"
            onClick={() => {
              onForward?.();
              onClose();
            }}
          >
            Forward
          </button>
        ) : null}
        {own ? (
          <button
            type="button"
            className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-center text-[15px] font-semibold text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
            onClick={() => {
              onUnsend?.();
              onClose();
            }}
          >
            Unsend
          </button>
        ) : null}
        {own ? (
          <button
            type="button"
            className="block w-full border-b border-[var(--z-border)] px-4 py-3.5 text-center text-[15px] font-semibold hover:bg-[var(--z-hover)]"
            onClick={() => {
              onInfo?.();
              onClose();
            }}
          >
            Info
          </button>
        ) : null}
        <button
          type="button"
          className="block w-full px-4 py-3.5 text-center text-[15px] font-semibold hover:bg-[var(--z-hover)]"
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </div>,
    document.body,
  );
}
