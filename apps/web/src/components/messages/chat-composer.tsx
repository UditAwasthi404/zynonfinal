"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { gifCacheKey, gifTtl } from "@/lib/message-cache";
import { cachePeek, cachedQuery } from "@/lib/query-cache";
import type { GifItem } from "@/lib/types";

const EMOJIS = [
  "😀", "😂", "🥹", "😍", "🥳", "😎", "🤔", "😢", "😡", "👍",
  "👎", "👏", "🙏", "🔥", "❤️", "💙", "✨", "🎉", "💯", "👀",
  "🙌", "💪", "🤝", "🫡", "😊", "🥰", "😴", "🤩", "😭", "🤗",
];

export type ComposerSend =
  | { type: "TEXT"; text: string; replyToId?: string; vanishMode?: boolean }
  | { type: "GIF"; mediaUrl: string; text?: string; vanishMode?: boolean }
  | { type: "IMAGE"; mediaUrl: string; text?: string; vanishMode?: boolean }
  | {
      type: "VOICE";
      mediaUrl: string;
      durationMs: number;
      vanishMode?: boolean;
    };

function ComposerIcon({
  name,
  className = "",
}: {
  name: "emoji" | "gif" | "image" | "mic" | "send" | "stop";
  className?: string;
}) {
  const common = {
    viewBox: "0 0 24 24",
    className,
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: 1.7,
  };
  switch (name) {
    case "emoji":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" d="M8.5 10h.01M15.5 10h.01M8.8 14.5a4 4 0 0 0 6.4 0" />
        </svg>
      );
    case "gif":
      return (
        <svg {...common}>
          <rect x="3.5" y="6" width="17" height="12" rx="2.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 14.5V9.5h2.2a1.8 1.8 0 1 1 0 3.6H9.2M13.5 9.5v5M16.5 9.5v5" />
        </svg>
      );
    case "image":
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
          <circle cx="9" cy="10" r="1.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m7.5 16 3.2-3.2a1.2 1.2 0 0 1 1.6 0L16 16.5l1.2-1.2a1.2 1.2 0 0 1 1.6 0L20 16.5" />
        </svg>
      );
    case "mic":
      return (
        <svg {...common}>
          <path strokeLinecap="round" d="M12 14a3 3 0 0 0 3-3V7a3 3 0 1 0-6 0v4a3 3 0 0 0 3 3z" />
          <path strokeLinecap="round" d="M7.5 11.5a4.5 4.5 0 0 0 9 0M12 16v2.5" />
        </svg>
      );
    case "stop":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <rect x="7" y="7" width="10" height="10" rx="2" />
        </svg>
      );
    case "send":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 12 19 5l-4.5 14-3.2-5.8L5 12z"
          />
        </svg>
      );
  }
}

export function ChatComposer({
  conversationId,
  onSend,
  onTyping,
  disabled,
  replyTo = null,
  onCancelReply,
  vanishMode = false,
}: {
  conversationId: string;
  onSend: (payload: ComposerSend) => void;
  onTyping?: (typing: boolean) => void;
  disabled?: boolean;
  replyTo?: { id: string; username: string; text: string } | null;
  onCancelReply?: () => void;
  vanishMode?: boolean;
}) {
  const [text, setText] = useState("");
  const [panel, setPanel] = useState<"none" | "emoji" | "gif">("none");
  const [mediaKind, setMediaKind] = useState<"gif" | "sticker">("gif");
  const [gifQ, setGifQ] = useState("");
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typingRef = useRef(false);
  const idleTimer = useRef<number | null>(null);
  const onTypingRef = useRef(onTyping);
  onTypingRef.current = onTyping;
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const cancelRec = useRef(false);
  const draftKey = `zynon.draft.${conversationId}`;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(draftKey);
      setText(saved ?? "");
    } catch {
      setText("");
    }
    requestAnimationFrame(resizeInput);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId]);

  useEffect(() => {
    try {
      if (text.trim()) window.localStorage.setItem(draftKey, text);
      else window.localStorage.removeItem(draftKey);
      window.dispatchEvent(
        new CustomEvent("zynon:draft-changed", {
          detail: { conversationId, text: text.trim() },
        }),
      );
    } catch {
      /* ignore */
    }
  }, [text, draftKey, conversationId]);

  useEffect(() => {
    if (!recording) {
      setRecSeconds(0);
      return;
    }
    const t = window.setInterval(() => {
      setRecSeconds(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 250);
    return () => window.clearInterval(t);
  }, [recording]);

  function setTyping(next: boolean) {
    if (typingRef.current === next) return;
    typingRef.current = next;
    onTypingRef.current?.(next);
  }

  function resizeInput() {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }

  useEffect(() => {
    return () => {
      if (idleTimer.current) window.clearTimeout(idleTimer.current);
      if (typingRef.current) onTypingRef.current?.(false);
      mediaRecorder.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (panel !== "gif") return;
    const term =
      gifQ.trim() || (mediaKind === "sticker" ? "hello" : "happy");
    const key = gifCacheKey(mediaKind, term);
    const warm = cachePeek<GifItem[]>(key);
    if (warm?.length) {
      setGifs(warm);
      setGifLoading(false);
    }
    const t = window.setTimeout(() => {
      if (!warm?.length) setGifLoading(true);
      void cachedQuery(key, () => api.searchGifs(term, mediaKind), {
        ttlMs: gifTtl(mediaKind),
        staleWhileRevalidate: true,
      })
        .then(setGifs)
        .catch(() => {
          if (!warm?.length) setGifs([]);
        })
        .finally(() => setGifLoading(false));
    }, 280);
    return () => window.clearTimeout(t);
  }, [gifQ, panel, mediaKind]);

  function submitText() {
    const value = text.trim();
    if (!value || disabled) return;
    setText("");
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      /* ignore */
    }
    setTyping(false);
    if (idleTimer.current) window.clearTimeout(idleTimer.current);
    onSend({
      type: "TEXT",
      text: value,
      replyToId: replyTo?.id,
      vanishMode: vanishMode || undefined,
    });
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      resizeInput();
    });
  }

  async function onPickImage(file: File | undefined) {
    if (!file || disabled) return;
    setRecError(null);
    setUploading(true);
    try {
      const res = await api.uploadMessageMedia(conversationId, file);
      const isGif = file.type === "image/gif";
      onSend({
        type: isGif ? "GIF" : "IMAGE",
        mediaUrl: res.url,
        vanishMode: vanishMode || undefined,
      });
    } catch (err) {
      setRecError(
        err instanceof ApiError ? err.message : "Could not upload image",
      );
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function startRecording() {
    setRecError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/ogg";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunks.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (cancelRec.current) {
          cancelRec.current = false;
          setRecording(false);
          return;
        }
        const blob = new Blob(chunks.current, { type: mime });
        const durationMs = Date.now() - startedAt.current;
        if (blob.size < 500 || durationMs < 400) {
          setRecording(false);
          setRecError("Hold a bit longer to record");
          return;
        }
        const file = new File(
          [blob],
          `voice-${Date.now()}.${mime.includes("ogg") ? "ogg" : "webm"}`,
          { type: mime },
        );
        void api
          .uploadMessageMedia(conversationId, file)
          .then((res) => {
            onSend({
              type: "VOICE",
              mediaUrl: res.url,
              durationMs,
              vanishMode: vanishMode || undefined,
            });
          })
          .catch((err) => {
            setRecError(
              err instanceof ApiError ? err.message : "Could not upload voice",
            );
          })
          .finally(() => setRecording(false));
      };
      cancelRec.current = false;
      mediaRecorder.current = rec;
      startedAt.current = Date.now();
      rec.start();
      setRecording(true);
    } catch {
      setRecError("Microphone permission required");
    }
  }

  function stopRecording(opts?: { cancel?: boolean }) {
    cancelRec.current = Boolean(opts?.cancel);
    mediaRecorder.current?.stop();
    mediaRecorder.current = null;
  }

  const canSend = Boolean(text.trim()) && !disabled && !uploading;

  return (
    <div className="z-msg-composer shrink-0 border-t border-[var(--z-border)] bg-[var(--z-surface)] px-3 py-3 sm:px-4">
      {panel === "emoji" ? (
        <div className="z-fade mb-2 flex flex-wrap gap-1 rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-bg)] p-2">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              className="rounded-lg px-1.5 text-lg transition-colors hover:bg-[var(--z-hover)]"
              onClick={() => {
                setText((t) => t + e);
                setPanel("none");
                inputRef.current?.focus();
                requestAnimationFrame(resizeInput);
              }}
            >
              {e}
            </button>
          ))}
        </div>
      ) : null}

      {panel === "gif" ? (
        <div className="z-fade mb-2 rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-bg)] p-2">
          <div className="mb-2 flex gap-1.5">
            <button
              type="button"
              className="z-chip"
              data-active={mediaKind === "gif"}
              onClick={() => setMediaKind("gif")}
            >
              GIFs
            </button>
            <button
              type="button"
              className="z-chip"
              data-active={mediaKind === "sticker"}
              onClick={() => setMediaKind("sticker")}
            >
              Stickers
            </button>
          </div>
          <input
            value={gifQ}
            onChange={(e) => setGifQ(e.target.value)}
            placeholder={
              mediaKind === "sticker" ? "Search stickers…" : "Search GIFs…"
            }
            className="mb-2 h-9 w-full rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-3 text-sm outline-none focus:border-[var(--z-accent)]"
          />
          {gifLoading ? (
            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="z-skeleton h-20" />
              ))}
            </div>
          ) : gifs.length === 0 ? (
            <div className="space-y-1.5 px-2 py-4 text-center text-xs text-[var(--z-muted)]">
              <p>
                {mediaKind === "sticker"
                  ? "No stickers found — try another search."
                  : "No GIFs found — try another search."}
              </p>
              <p>
                Add a free{" "}
                <a
                  href="https://developers.giphy.com/dashboard/"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[var(--z-accent)] hover:underline"
                >
                  GIPHY_API_KEY
                </a>{" "}
                to <code className="text-[11px]">apps/backend/.env</code> and
                restart the API.
              </p>
            </div>
          ) : (
            <div
              className={[
                "grid max-h-48 gap-1.5 overflow-y-auto",
                mediaKind === "sticker" ? "grid-cols-4" : "grid-cols-3",
              ].join(" ")}
            >
              {gifs.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={[
                    "overflow-hidden rounded-lg transition-opacity hover:opacity-90",
                    mediaKind === "sticker"
                      ? "bg-[var(--z-surface)] p-1"
                      : "",
                  ].join(" ")}
                  onClick={() => {
                    onSend({
                      type: "GIF",
                      mediaUrl: g.url,
                      vanishMode: vanishMode || undefined,
                    });
                    setPanel("none");
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={g.previewUrl || g.url}
                    alt=""
                    className={[
                      "w-full",
                      mediaKind === "sticker"
                        ? "h-16 object-contain"
                        : "h-20 object-cover",
                    ].join(" ")}
                    loading="lazy"
                  />
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-center text-[10px] tracking-wide text-[var(--z-muted)]">
            Powered by GIPHY
          </p>
        </div>
      ) : null}

      {replyTo ? (
        <div className="mb-2 flex items-start gap-2 rounded-[14px] border border-[var(--z-border)] bg-[var(--z-bg)] px-3 py-2">
          <div className="min-w-0 flex-1 border-l-2 border-[var(--z-accent)] pl-2.5">
            <p className="text-[12px] font-semibold text-[var(--z-accent)]">
              Replying to {replyTo.username}
            </p>
            <p className="truncate text-[12px] text-[var(--z-muted)]">
              {replyTo.text || "Message"}
            </p>
          </div>
          <button
            type="button"
            className="z-icon-btn !h-7 !w-7 shrink-0"
            aria-label="Cancel reply"
            onClick={() => onCancelReply?.()}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      ) : null}

      {vanishMode ? (
        <p className="mb-2 text-center text-[11px] font-medium text-[var(--z-muted)]">
          Vanish mode on — new messages may disappear after viewing
        </p>
      ) : null}

      {recError ? (
        <p className="mb-2 text-center text-xs text-[var(--z-danger)]">
          {recError}
        </p>
      ) : null}

      {recording ? (
        <div className="mb-2 flex items-center justify-center gap-3 text-xs font-medium text-[var(--z-danger)]">
          <span className="z-msg-rec-dot h-2 w-2 rounded-full bg-[var(--z-danger)]" />
          <span className="tabular-nums">
            Recording {Math.floor(recSeconds / 60)}:
            {(recSeconds % 60).toString().padStart(2, "0")}
          </span>
          <button
            type="button"
            className="rounded-full px-2 py-0.5 text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
            onClick={() => stopRecording({ cancel: true })}
          >
            Cancel
          </button>
        </div>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitText();
        }}
        className="z-msg-composer-shell flex items-end gap-1.5 rounded-[22px] border border-[var(--z-border)] bg-[var(--z-bg)] px-1.5 py-1.5 shadow-[var(--z-shadow-soft)]"
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => void onPickImage(e.target.files?.[0])}
        />

        <button
          type="button"
          disabled={disabled || uploading}
          className="z-icon-btn !h-9 !w-9 shrink-0"
          aria-label="Emoji"
          aria-pressed={panel === "emoji"}
          onClick={() => setPanel((p) => (p === "emoji" ? "none" : "emoji"))}
        >
          <ComposerIcon name="emoji" className="h-5 w-5" />
        </button>
        <button
          type="button"
          disabled={disabled || uploading}
          className="z-icon-btn !h-9 !w-9 shrink-0"
          aria-label="GIF"
          aria-pressed={panel === "gif"}
          onClick={() => setPanel((p) => (p === "gif" ? "none" : "gif"))}
        >
          <ComposerIcon name="gif" className="h-5 w-5" />
        </button>
        <button
          type="button"
          disabled={disabled || uploading}
          className="z-icon-btn !h-9 !w-9 shrink-0"
          aria-label="Attach photo"
          onClick={() => fileRef.current?.click()}
        >
          <ComposerIcon name="image" className="h-5 w-5" />
        </button>

        <textarea
          ref={inputRef}
          value={text}
          rows={1}
          onChange={(e) => {
            const v = e.target.value;
            setText(v);
            resizeInput();
            if (v.trim()) {
              setTyping(true);
              if (idleTimer.current) window.clearTimeout(idleTimer.current);
              idleTimer.current = window.setTimeout(() => setTyping(false), 1500);
            } else {
              if (idleTimer.current) window.clearTimeout(idleTimer.current);
              setTyping(false);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submitText();
            }
          }}
          maxLength={2200}
          placeholder={uploading ? "Uploading…" : "Message…"}
          autoComplete="off"
          disabled={disabled || uploading}
          className="max-h-[120px] min-h-[36px] min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-5 outline-none placeholder:text-[var(--z-muted)] disabled:opacity-50"
        />

        {canSend ? (
          <button
            type="submit"
            className="z-msg-send-pop inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--z-accent)] text-[var(--z-ink-fg)] transition-transform hover:bg-[var(--z-accent-hover)] active:scale-95"
            aria-label="Send"
          >
            <ComposerIcon name="send" className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled || uploading}
            className={[
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors",
              recording
                ? "bg-[var(--z-danger)] text-[var(--z-ink-fg)]"
                : "text-[var(--z-muted)] hover:bg-[var(--z-hover)]",
            ].join(" ")}
            aria-label={recording ? "Stop recording" : "Record voice"}
            onClick={() => {
              if (recording) stopRecording();
              else void startRecording();
            }}
          >
            <ComposerIcon
              name={recording ? "stop" : "mic"}
              className="h-5 w-5"
            />
          </button>
        )}
      </form>
    </div>
  );
}
