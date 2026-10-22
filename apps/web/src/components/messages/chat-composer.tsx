"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, api , friendlyError } from "@/lib/api";
import { type MusicTrack } from "@/components/create/music-search-picker";
import { CameraIcon, MusicIcon } from "@/components/ui/icons";
import { encodeMusicMessageMeta } from "@/lib/music-message";
import { gifCacheKey, gifTtl } from "@/lib/message-cache";
import {
  playingPreviewKey,
  stopPreview,
  subscribePreview,
  togglePreview,
} from "@/lib/music-playback";
import { cachePeek, cachedQuery } from "@/lib/query-cache";
import { QuickPollForm, pollText, rpsText } from "./chat-interactive";
import type { GifItem, MusicSearchItem } from "@/lib/types";

const EMOJI_CATEGORIES: { id: string; label: string; emojis: string[] }[] = [
  {
    id: "smileys",
    label: "Smileys",
    emojis: [
      "😀", "😂", "🥹", "😍", "🥰", "😊", "😉", "😎", "🤩", "🥳",
      "🤔", "😴", "😢", "😭", "😡", "🤬", "🤗", "🫡", "😇", "🫠",
    ],
  },
  {
    id: "gestures",
    label: "Gestures",
    emojis: [
      "👍", "👎", "👏", "🙌", "🙏", "💪", "🤝", "✌️", "🤞", "👋",
      "🫶", "👌", "🤙", "👊", "🤘", "🤟", "👀", "💅", "👈", "👉",
    ],
  },
  {
    id: "hearts",
    label: "Hearts",
    emojis: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "💔", "❣️",
      "💕", "💞", "💓", "💗", "💖", "💘", "💝", "✨", "⭐", "💫",
    ],
  },
  {
    id: "fun",
    label: "Fun",
    emojis: [
      "🔥", "💯", "🎉", "🎊", "🎈", "🎁", "🏆", "🎯", "⚡️", "💥",
      "🌟", "☀️", "🌙", "🌈", "🍕", "☕", "🎵", "📸", "💬", "🚀",
    ],
  },
];

const WAVE_BARS = 28;

export type ComposerSend =
  | { type: "TEXT"; text: string; replyToId?: string; vanishMode?: boolean }
  | { type: "GIF"; mediaUrl: string; text?: string; vanishMode?: boolean }
  | { type: "IMAGE"; mediaUrl: string; text?: string; vanishMode?: boolean }
  | {
      type: "VOICE";
      mediaUrl: string;
      durationMs: number;
      vanishMode?: boolean;
    }
  | {
      type: "MUSIC";
      mediaUrl: string;
      text: string;
      durationMs?: number;
      vanishMode?: boolean;
    };

type Panel = "none" | "emoji" | "media";
type MediaTab = "gif" | "sticker" | "music";
type VoicePhase = "idle" | "recording" | "preview" | "uploading";

function toMusicTrack(r: MusicSearchItem): MusicTrack {
  return {
    id: r.id,
    videoId: r.videoId || r.id,
    title: r.title,
    artist: r.artist,
    thumbnailUrl: r.artworkUrl ?? r.thumbnailUrl ?? null,
    url: r.url ?? "",
    previewUrl: r.previewUrl ?? null,
    source: r.source,
    album: r.album,
    durationSec: r.durationSec,
  };
}

function formatTrackDuration(sec?: number | null) {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

type VoiceDraft = {
  blob: Blob;
  url: string;
  durationMs: number;
  mime: string;
};

function formatClock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}

function ComposerIcon({
  name,
  className = "",
}: {
  name:
    | "emoji"
    | "gif"
    | "media"
    | "image"
    | "mic"
    | "send"
    | "stop"
    | "close"
    | "trash"
    | "play"
    | "pause"
    | "check";
  className?: string;
}) {
  const common = {
    viewBox: "0 0 24 24",
    className,
    fill: "none" as const,
    stroke: "currentColor",
    strokeWidth: 1.75,
  };
  switch (name) {
    case "emoji":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path
            strokeLinecap="round"
            d="M8.5 10h.01M15.5 10h.01M8.8 14.5a4 4 0 0 0 6.4 0"
          />
        </svg>
      );
    case "gif":
      return (
        <svg {...common}>
          <rect x="3.5" y="6" width="17" height="12" rx="2.5" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 14.5V9.5h2.2a1.8 1.8 0 1 1 0 3.6H9.2M13.5 9.5v5M16.5 9.5v5"
          />
        </svg>
      );
    case "media":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 18V6.4a1.4 1.4 0 0 1 1.9-1.3L18 7.5"
          />
          <circle cx="7.5" cy="18" r="2.5" />
          <circle cx="16.5" cy="15.5" r="2.5" />
        </svg>
      );
    case "image":
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
          <circle cx="9" cy="10" r="1.5" />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m7.5 16 3.2-3.2a1.2 1.2 0 0 1 1.6 0L16 16.5l1.2-1.2a1.2 1.2 0 0 1 1.6 0L20 16.5"
          />
        </svg>
      );
    case "mic":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            d="M12 14a3 3 0 0 0 3-3V7a3 3 0 1 0-6 0v4a3 3 0 0 0 3 3z"
          />
          <path strokeLinecap="round" d="M7.5 11.5a4.5 4.5 0 0 0 9 0M12 16v2.5" />
        </svg>
      );
    case "stop":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <rect x="7.5" y="7.5" width="9" height="9" rx="1.5" />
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
    case "close":
      return (
        <svg {...common}>
          <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
        </svg>
      );
    case "trash":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 7h14M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7M8 7l.6 11.2A1.5 1.5 0 0 0 10.1 19.5h3.8a1.5 1.5 0 0 0 1.5-1.3L16 7"
          />
        </svg>
      );
    case "play":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <path d="M8 5.5v13l11-6.5L8 5.5z" />
        </svg>
      );
    case "pause":
      return (
        <svg {...common} fill="currentColor" stroke="none">
          <rect x="6.5" y="5.5" width="3.5" height="13" rx="1" />
          <rect x="14" y="5.5" width="3.5" height="13" rx="1" />
        </svg>
      );
    case "check":
      return (
        <svg {...common}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5.5 12.5 10 17l8.5-9.5"
          />
        </svg>
      );
  }
}

function Waveform({
  levels,
  active,
  progress = 1,
}: {
  levels: number[];
  active?: boolean;
  progress?: number;
}) {
  return (
    <div
      className="z-msg-wave flex h-9 min-w-0 flex-1 items-center gap-[2px]"
      aria-hidden
    >
      {levels.map((level, i) => {
        const lit = i / levels.length <= progress;
        const h = Math.max(0.14, Math.min(1, level));
        return (
          <span
            key={i}
            className={[
              "z-msg-wave-bar inline-block w-[3px] rounded-full transition-[height,opacity,background-color] duration-75",
              active && lit
                ? "bg-[var(--z-danger)]"
                : lit
                  ? "bg-[var(--z-accent)]"
                  : "bg-[var(--z-viz-idle)]",
            ].join(" ")}
            style={{
              height: `${Math.round(h * 100)}%`,
              opacity: lit ? 0.55 + h * 0.45 : 0.35,
            }}
          />
        );
      })}
    </div>
  );
}

export function ChatComposer({
  conversationId,
  onSend,
  onTyping,
  disabled,
  replyTo = null,
  onCancelReply,
  vanishMode = false,
  onSnap,
}: {
  conversationId: string;
  onSend: (payload: ComposerSend) => void;
  onTyping?: (typing: boolean) => void;
  disabled?: boolean;
  replyTo?: { id: string; username: string; text: string } | null;
  onCancelReply?: () => void;
  vanishMode?: boolean;
  /** Shows a camera button that opens the snap capture. */
  onSnap?: () => void;
}) {
  const [text, setText] = useState("");
  const [playOpen, setPlayOpen] = useState(false);
  const [playMode, setPlayMode] = useState<"poll" | null>(null);
  const [panel, setPanel] = useState<Panel>("none");
  const [emojiCat, setEmojiCat] = useState(EMOJI_CATEGORIES[0]!.id);
  const [mediaTab, setMediaTab] = useState<MediaTab>("gif");
  const [gifQ, setGifQ] = useState("");
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [musicQ, setMusicQ] = useState("");
  const [listenTogether, setListenTogether] = useState(false);
  const [musicItems, setMusicItems] = useState<MusicTrack[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicImporting, setMusicImporting] = useState<string | null>(null);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [voicePhase, setVoicePhase] = useState<VoicePhase>("idle");
  const playingMusicKey = useSyncExternalStore(
    subscribePreview,
    playingPreviewKey,
    () => null,
  );
  const [recSeconds, setRecSeconds] = useState(0);
  const [waveLevels, setWaveLevels] = useState<number[]>(() =>
    Array.from({ length: WAVE_BARS }, () => 0.18),
  );
  const [voiceDraft, setVoiceDraft] = useState<VoiceDraft | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [stagedImage, setStagedImage] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [recError, setRecError] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const mediaSearchRef = useRef<HTMLInputElement>(null);
  const musicGenRef = useRef(0);
  const typingRef = useRef(false);
  const idleTimer = useRef<number | null>(null);
  const onTypingRef = useRef(onTyping);
  onTypingRef.current = onTyping;
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const cancelRec = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceDraftUrlRef = useRef<string | null>(null);
  const draftKey = `zynon.draft.${conversationId}`;

  function clearVoiceDraft() {
    if (voiceDraftUrlRef.current) {
      URL.revokeObjectURL(voiceDraftUrlRef.current);
      voiceDraftUrlRef.current = null;
    }
    setVoiceDraft(null);
    setPreviewPlaying(false);
    setPreviewProgress(0);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
  }

  function stopVisualizer() {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    analyserRef.current = null;
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setWaveLevels(Array.from({ length: WAVE_BARS }, () => 0.18));
  }

  function startVisualizer(stream: MediaStream) {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        const a = analyserRef.current;
        if (!a) return;
        a.getByteFrequencyData(data);
        const next: number[] = [];
        for (let i = 0; i < WAVE_BARS; i++) {
          const idx = Math.min(
            data.length - 1,
            Math.floor((i / WAVE_BARS) * data.length),
          );
          next.push(0.12 + (data[idx]! / 255) * 0.88);
        }
        setWaveLevels(next);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      /* visualizer optional */
    }
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(draftKey);
      setText(saved ?? "");
    } catch {
      setText("");
    }
    setPanel("none");
    setVoicePhase("idle");
    clearVoiceDraft();
    stopVisualizer();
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
    if (voicePhase !== "recording") {
      setRecSeconds(0);
      return;
    }
    const t = window.setInterval(() => {
      setRecSeconds(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 200);
    return () => window.clearInterval(t);
  }, [voicePhase]);

  useEffect(() => {
    if (panel === "media") {
      requestAnimationFrame(() => mediaSearchRef.current?.focus());
    } else {
      stopPreview();
    }
  }, [panel, mediaTab]);

  useEffect(() => () => stopPreview(), []);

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
      cancelRec.current = true;
      mediaRecorder.current?.stop();
      stopVisualizer();
      if (voiceDraftUrlRef.current) {
        URL.revokeObjectURL(voiceDraftUrlRef.current);
        voiceDraftUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (panel !== "media" || mediaTab === "music") return;
    const term =
      gifQ.trim() || (mediaTab === "sticker" ? "hello" : "happy");
    const key = gifCacheKey(mediaTab, term);
    const warm = cachePeek<GifItem[]>(key);
    if (warm?.length) {
      setGifs(warm);
      setGifLoading(false);
    }
    const t = window.setTimeout(() => {
      if (!warm?.length) setGifLoading(true);
      void cachedQuery(key, () => api.searchGifs(term, mediaTab), {
        ttlMs: gifTtl(mediaTab),
        staleWhileRevalidate: true,
      })
        .then(setGifs)
        .catch(() => {
          if (!warm?.length) setGifs([]);
        })
        .finally(() => setGifLoading(false));
    }, 280);
    return () => window.clearTimeout(t);
  }, [gifQ, panel, mediaTab]);

  useEffect(() => {
    if (panel !== "media" || mediaTab !== "music") return;
    const q = musicQ.trim();
    const gen = ++musicGenRef.current;
    if (q.length < 2) {
      setMusicItems([]);
      setMusicLoading(false);
      return;
    }
    setMusicLoading(true);
    setMusicError(null);
    const t = window.setTimeout(() => {
      void api
        .searchMusic(q)
        .then((rows) => {
          if (gen !== musicGenRef.current) return;
          setMusicItems(rows.map(toMusicTrack));
        })
        .catch((err) => {
          if (gen !== musicGenRef.current) return;
          setMusicItems([]);
          setMusicError(
            friendlyError(err, "Music search isn't available right now. Try again soon."),
          );
        })
        .finally(() => {
          if (gen === musicGenRef.current) setMusicLoading(false);
        });
    }, 320);
    return () => window.clearTimeout(t);
  }, [musicQ, panel, mediaTab]);

  async function sendMusicTrack(t: MusicTrack) {
    if (musicImporting || disabled) return;
    setRecError(null);
    setMusicError(null);
    stopPreview();

    let audioUrl = t.audioUrl ?? t.previewUrl;
    if (t.source && !t.audioUrl) {
      setMusicImporting(t.id);
      try {
        const res = await api.importMusic(t.source, t.id);
        audioUrl = res.audioUrl;
      } catch (err) {
        setMusicError(
          err instanceof ApiError
            ? err.message
            : "Couldn't add this song. Try another.",
        );
        setMusicImporting(null);
        return;
      } finally {
        setMusicImporting(null);
      }
    }
    if (!audioUrl) {
      setMusicError("No preview available for this track");
      return;
    }

    onSend({
      type: "MUSIC",
      mediaUrl: audioUrl,
      text: encodeMusicMessageMeta({
        title: t.title,
        artist: t.artist,
        artworkUrl: t.thumbnailUrl,
        trackId: t.id,
        together: listenTogether || undefined,
      }),
      durationMs: t.durationSec ? t.durationSec * 1000 : undefined,
      vanishMode: vanishMode || undefined,
    });
    setPanel("none");
    setMusicQ("");
    setMusicItems([]);
  }

  function clearStagedImage() {
    setStagedImage((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    if (fileRef.current) fileRef.current.value = "";
  }

  function submitText() {
    if (stagedImage) {
      void sendStagedImage();
      return;
    }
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

  function onPickImage(file: File | undefined) {
    if (!file || disabled) return;
    setRecError(null);
    setStagedImage((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return {
        file,
        previewUrl: URL.createObjectURL(file),
      };
    });
    if (fileRef.current) fileRef.current.value = "";
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function sendStagedImage() {
    if (!stagedImage || disabled || uploading) return;
    const { file } = stagedImage;
    const caption = text.trim();
    setRecError(null);
    setUploading(true);
    try {
      const res = await api.uploadMessageMedia(conversationId, file);
      const isGif = file.type === "image/gif";
      clearStagedImage();
      if (caption) {
        setText("");
        try {
          window.localStorage.removeItem(draftKey);
        } catch {
          /* ignore */
        }
      }
      onSend({
        type: isGif ? "GIF" : "IMAGE",
        mediaUrl: res.url,
        text: caption || undefined,
        vanishMode: vanishMode || undefined,
      });
    } catch (err) {
      setRecError(
        err instanceof ApiError ? err.message : "Could not upload image",
      );
    } finally {
      setUploading(false);
    }
  }

  async function startRecording() {
    if (disabled || uploading || voicePhase !== "idle") return;
    setRecError(null);
    setPanel("none");
    clearVoiceDraft();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "audio/ogg";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunks.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.current.push(e.data);
      };
      rec.onstop = () => {
        stopVisualizer();
        if (cancelRec.current) {
          cancelRec.current = false;
          setVoicePhase("idle");
          return;
        }
        const blob = new Blob(chunks.current, { type: mime });
        const durationMs = Date.now() - startedAt.current;
        if (blob.size < 500 || durationMs < 400) {
          setVoicePhase("idle");
          setRecError("Hold a bit longer to record");
          return;
        }
        const url = URL.createObjectURL(blob);
        voiceDraftUrlRef.current = url;
        setVoiceDraft({ blob, url, durationMs, mime });
        setWaveLevels(
          Array.from({ length: WAVE_BARS }, (_, i) => {
            const t = i / WAVE_BARS;
            return 0.2 + Math.sin(t * Math.PI * 4) * 0.25 + (i % 3) * 0.08;
          }),
        );
        setVoicePhase("preview");
      };
      cancelRec.current = false;
      mediaRecorder.current = rec;
      startedAt.current = Date.now();
      startVisualizer(stream);
      rec.start(80);
      setVoicePhase("recording");
    } catch {
      stopVisualizer();
      setVoicePhase("idle");
      setRecError("Microphone permission required");
    }
  }

  function stopRecording(opts?: { cancel?: boolean }) {
    cancelRec.current = Boolean(opts?.cancel);
    mediaRecorder.current?.stop();
    mediaRecorder.current = null;
  }

  function discardVoice() {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    clearVoiceDraft();
    setVoicePhase("idle");
  }

  function togglePreviewPlay() {
    if (!voiceDraft) return;
    let audio = previewAudioRef.current;
    if (!audio) {
      audio = new Audio(voiceDraft.url);
      previewAudioRef.current = audio;
      audio.addEventListener("timeupdate", () => {
        if (!audio || !audio.duration) return;
        setPreviewProgress(audio.currentTime / audio.duration);
      });
      audio.addEventListener("ended", () => {
        setPreviewPlaying(false);
        setPreviewProgress(0);
      });
    }
    if (previewPlaying) {
      audio.pause();
      setPreviewPlaying(false);
    } else {
      void audio
        .play()
        .then(() => setPreviewPlaying(true))
        .catch(() => setPreviewPlaying(false));
    }
  }

  async function sendVoice() {
    if (!voiceDraft || disabled) return;
    setRecError(null);
    setVoicePhase("uploading");
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      setPreviewPlaying(false);
    }
    const ext = voiceDraft.mime.includes("ogg") ? "ogg" : "webm";
    const file = new File(
      [voiceDraft.blob],
      `voice-${Date.now()}.${ext}`,
      { type: voiceDraft.mime },
    );
    try {
      const res = await api.uploadMessageMedia(conversationId, file);
      onSend({
        type: "VOICE",
        mediaUrl: res.url,
        durationMs: voiceDraft.durationMs,
        vanishMode: vanishMode || undefined,
      });
      clearVoiceDraft();
      setVoicePhase("idle");
    } catch (err) {
      setRecError(
        err instanceof ApiError ? err.message : "Could not upload voice",
      );
      setVoicePhase("preview");
    }
  }

  function insertEmoji(e: string) {
    setText((t) => t + e);
    inputRef.current?.focus();
    requestAnimationFrame(resizeInput);
  }

  const canSend = (Boolean(text.trim()) || Boolean(stagedImage)) && !disabled && !uploading;
  const busy = disabled || uploading || voicePhase === "uploading";
  const activeEmojis =
    EMOJI_CATEGORIES.find((c) => c.id === emojiCat)?.emojis ??
    EMOJI_CATEGORIES[0]!.emojis;
  const inVoiceUi =
    voicePhase === "recording" ||
    voicePhase === "preview" ||
    voicePhase === "uploading";

  return (
    <div className="z-msg-composer shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-4">
      {panel === "emoji" && !inVoiceUi ? (
        <div className="z-msg-attach-panel z-fade mb-2 overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-bg)] shadow-[var(--z-shadow-soft)]">
          <div className="flex items-center justify-between border-b border-[var(--z-border)] px-3 py-2">
            <p className="text-xs font-semibold text-[var(--z-text)]">Emoji</p>
            <button
              type="button"
              className="z-icon-btn !h-7 !w-7"
              aria-label="Close emoji"
              onClick={() => setPanel("none")}
            >
              <ComposerIcon name="close" className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex gap-1 overflow-x-auto px-2 pt-2">
            {EMOJI_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={[
                  "shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors",
                  emojiCat === cat.id
                    ? "bg-[var(--z-accent-soft)] text-[var(--z-accent-text)]"
                    : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
                ].join(" ")}
                onClick={() => setEmojiCat(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
          <div className="grid max-h-[168px] grid-cols-8 gap-0.5 overflow-y-auto p-2 sm:grid-cols-10">
            {activeEmojis.map((e, i) => (
              <button
                key={`${e}-${i}`}
                type="button"
                className="flex h-9 items-center justify-center rounded-lg text-[22px] leading-none transition-colors hover:bg-[var(--z-hover)] active:scale-95"
                onClick={() => insertEmoji(e)}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {panel === "media" && !inVoiceUi ? (
        <div className="z-msg-attach-panel z-fade mb-2 overflow-hidden rounded-2xl border border-[var(--z-border)] bg-[var(--z-bg)] shadow-[var(--z-shadow-soft)]">
          <div className="flex items-center gap-2 border-b border-[var(--z-border)] px-2 py-2">
            <div className="flex flex-1 gap-0.5 rounded-full bg-[var(--z-surface)] p-0.5">
              {(
                [
                  { id: "gif", label: "GIFs" },
                  { id: "sticker", label: "Stickers" },
                  { id: "music", label: "Music" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={[
                    "flex-1 rounded-full py-1.5 text-[11px] font-semibold transition-colors",
                    mediaTab === tab.id
                      ? "bg-[var(--z-accent)] text-[var(--z-ink-fg)]"
                      : "text-[var(--z-muted)] hover:text-[var(--z-text)]",
                  ].join(" ")}
                  onClick={() => setMediaTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="z-icon-btn !h-8 !w-8 shrink-0"
              aria-label="Close media"
              onClick={() => {
                stopPreview();
                setPanel("none");
              }}
            >
              <ComposerIcon name="close" className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="px-2 pt-2">
            <div className="relative">
              <svg
                viewBox="0 0 24 24"
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--z-muted)]"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="11" cy="11" r="6.5" />
                <path strokeLinecap="round" d="m16 16 3.5 3.5" />
              </svg>
              <input
                ref={mediaSearchRef}
                value={mediaTab === "music" ? musicQ : gifQ}
                onChange={(e) => {
                  if (mediaTab === "music") setMusicQ(e.target.value);
                  else setGifQ(e.target.value);
                }}
                placeholder={
                  mediaTab === "sticker"
                    ? "Search stickers…"
                    : mediaTab === "music"
                      ? "Search songs or artists…"
                      : "Search GIFs…"
                }
                className="h-9 w-full rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] pl-9 pr-3 text-sm outline-none transition-colors placeholder:text-[var(--z-muted)] focus:border-[var(--z-accent)]"
              />
            </div>
          </div>

          <div className="p-2">
            {mediaTab === "music" ? (
              <>
                <label className="mb-2 flex cursor-pointer items-center justify-between gap-3 rounded-[14px] bg-[var(--z-surface-soft)] px-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold">🎧 Listen together</span>
                    <span className="block text-[11px] text-[var(--z-muted)]">Everyone who joins hears the same moment</span>
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={listenTogether}
                    onChange={(e) => setListenTogether(e.target.checked)}
                    className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-[var(--z-border-strong)] transition-colors before:block before:h-4 before:w-4 before:translate-x-0.5 before:translate-y-0.5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:bg-[var(--z-accent)] checked:before:translate-x-[18px]"
                  />
                </label>
                {musicError ? (
                  <p className="mb-2 px-1 text-center text-xs text-[var(--z-danger)]">
                    {musicError}
                  </p>
                ) : null}
                {musicLoading ? (
                  <div className="space-y-1.5">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="z-skeleton h-14 rounded-xl" />
                    ))}
                  </div>
                ) : musicQ.trim().length < 2 ? (
                  <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--z-accent-soft)] text-[var(--z-accent-text)]">
                      <MusicIcon size={18} />
                    </span>
                    <p className="text-xs font-medium text-[var(--z-text)]">
                      Share a song
                    </p>
                    <p className="text-[11px] text-[var(--z-muted)]">
                      Type at least 2 characters to search
                    </p>
                  </div>
                ) : musicItems.length === 0 ? (
                  <div className="space-y-1 px-2 py-8 text-center text-xs text-[var(--z-muted)]">
                    <p className="font-medium text-[var(--z-text)]">
                      No songs found
                    </p>
                    <p>Try another search term.</p>
                  </div>
                ) : (
                  <ul className="max-h-[240px] space-y-1 overflow-y-auto overscroll-contain">
                    {musicItems.map((t) => {
                      const playing = playingMusicKey === t.id;
                      const importing = musicImporting === t.id;
                      return (
                        <li
                          key={t.id}
                          className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-[var(--z-hover)]"
                        >
                          <button
                            type="button"
                            disabled={!t.previewUrl}
                            aria-label={
                              playing ? `Pause ${t.title}` : `Play ${t.title}`
                            }
                            className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[var(--z-surface)] disabled:opacity-40"
                            onClick={() => {
                              if (!t.previewUrl) return;
                              void togglePreview(t.id, t.previewUrl).catch(
                                () =>
                                  setMusicError("Couldn't play this preview."),
                              );
                            }}
                          >
                            {t.thumbnailUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={t.thumbnailUrl}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-[var(--z-muted)]">
                                <MusicIcon size={16} />
                              </span>
                            )}
                            <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-[11px] font-bold text-white">
                              {playing ? "Ⅱ" : "▶"}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(musicImporting) || busy}
                            className="min-w-0 flex-1 text-left disabled:opacity-60"
                            onClick={() => void sendMusicTrack(t)}
                          >
                            <span className="block truncate text-[13px] font-semibold">
                              {t.title}
                            </span>
                            <span className="block truncate text-[11px] text-[var(--z-muted)]">
                              {t.artist}
                              {t.durationSec
                                ? ` · ${formatTrackDuration(t.durationSec)}`
                                : ""}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(musicImporting) || busy}
                            className="shrink-0 rounded-full bg-[var(--z-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--z-accent-text)] disabled:opacity-50"
                            onClick={() => void sendMusicTrack(t)}
                          >
                            {importing ? "…" : "Send"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            ) : gifLoading ? (
              <div
                className={[
                  "grid gap-1.5",
                  mediaTab === "sticker" ? "grid-cols-4" : "grid-cols-3",
                ].join(" ")}
              >
                {Array.from({
                  length: mediaTab === "sticker" ? 8 : 6,
                }).map((_, i) => (
                  <div
                    key={i}
                    className={[
                      "z-skeleton rounded-xl",
                      mediaTab === "sticker" ? "h-[72px]" : "h-[88px]",
                    ].join(" ")}
                  />
                ))}
              </div>
            ) : gifs.length === 0 ? (
              <div className="space-y-1.5 px-2 py-8 text-center text-xs text-[var(--z-muted)]">
                <p className="font-medium text-[var(--z-text)]">
                  {mediaTab === "sticker"
                    ? "No stickers found"
                    : "No GIFs found"}
                </p>
                <p>Try another search term.</p>
              </div>
            ) : (
              <div
                className={[
                  "grid max-h-[220px] gap-1.5 overflow-y-auto overscroll-contain",
                  mediaTab === "sticker" ? "grid-cols-4" : "grid-cols-3",
                ].join(" ")}
              >
                {gifs.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={[
                      "group relative overflow-hidden rounded-xl transition-transform active:scale-[0.97]",
                      mediaTab === "sticker"
                        ? "bg-[var(--z-surface)] p-1.5 ring-1 ring-[var(--z-border)]"
                        : "bg-[var(--z-surface)]",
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
                        "w-full transition-opacity group-hover:opacity-90",
                        mediaTab === "sticker"
                          ? "h-[64px] object-contain"
                          : "h-[88px] object-cover",
                      ].join(" ")}
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            )}
            {mediaTab !== "music" ? (
              <p className="mt-2 text-center text-[10px] tracking-wide text-[var(--z-muted)]">
                Powered by GIPHY
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {replyTo && !inVoiceUi ? (
        <div className="mb-2 flex items-start gap-2 rounded-2xl border border-[var(--z-border)] bg-[var(--z-bg)] px-3 py-2">
          <div className="min-w-0 flex-1 border-l-2 border-[var(--z-accent)] pl-2.5">
            <p className="text-[12px] font-semibold text-[var(--z-accent-text)]">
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
            <ComposerIcon name="close" className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {stagedImage && !inVoiceUi ? (
        <div className="mb-2 flex items-center justify-between gap-3 rounded-2xl border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 py-2 z-enter">
          <div className="flex min-w-0 items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={stagedImage.previewUrl}
              alt="Staged attachment"
              className="h-11 w-11 shrink-0 rounded-lg border border-[var(--z-border)] object-cover"
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--z-text)]">
                {stagedImage.file.name || "Image attachment"}
              </p>
              <p className="truncate text-[11px] text-[var(--z-muted)]">
                {Math.max(1, Math.round(stagedImage.file.size / 1024))} KB · Ready to send
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={uploading}
              onClick={clearStagedImage}
              className="rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-2.5 py-1 text-xs font-medium text-[var(--z-muted)] hover:text-[var(--z-text)] disabled:opacity-50"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => void sendStagedImage()}
              className="rounded-full bg-[var(--z-accent)] px-3 py-1 text-xs font-semibold text-[var(--z-ink-fg)] hover:bg-[var(--z-accent-hover)] disabled:opacity-50"
            >
              {uploading ? "Sending…" : "Send photo"}
            </button>
          </div>
        </div>
      ) : null}

      {vanishMode && !inVoiceUi ? (
        <p className="mb-2 text-center text-[11px] font-medium text-[var(--z-muted)]">
          Vanish mode on — new messages may disappear after viewing
        </p>
      ) : null}

      {recError ? (
        <p className="mb-2 text-center text-xs text-[var(--z-danger)]">
          {recError}
        </p>
      ) : null}

      {inVoiceUi ? (
        <div className="z-msg-voice-bar z-fade flex items-center gap-2 rounded-[22px] border border-[var(--z-border)] bg-[var(--z-bg)] px-2 py-2 shadow-[var(--z-shadow-soft)]">
          {voicePhase === "recording" ? (
            <>
              <button
                type="button"
                className="z-icon-btn !h-10 !w-10 shrink-0 text-[var(--z-danger)]"
                aria-label="Cancel recording"
                onClick={() => stopRecording({ cancel: true })}
              >
                <ComposerIcon name="trash" className="h-5 w-5" />
              </button>
              <div className="flex min-w-0 flex-1 items-center gap-2.5 px-1">
                <span className="z-msg-rec-dot h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--z-danger)]" />
                <Waveform levels={waveLevels} active />
                <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--z-danger)]">
                  {formatClock(recSeconds)}
                </span>
              </div>
              <button
                type="button"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--z-danger)] text-[var(--z-ink-fg)] transition-transform active:scale-95"
                aria-label="Stop recording"
                onClick={() => stopRecording()}
              >
                <ComposerIcon name="stop" className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={voicePhase === "uploading"}
                className="z-icon-btn !h-10 !w-10 shrink-0"
                aria-label="Discard voice note"
                onClick={discardVoice}
              >
                <ComposerIcon name="trash" className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={voicePhase === "uploading"}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--z-accent-soft)] text-[var(--z-accent-text)] transition-transform active:scale-95 disabled:opacity-50"
                aria-label={previewPlaying ? "Pause preview" : "Play preview"}
                onClick={togglePreviewPlay}
              >
                <ComposerIcon
                  name={previewPlaying ? "pause" : "play"}
                  className="h-4 w-4"
                />
              </button>
              <div className="flex min-w-0 flex-1 flex-col gap-1 px-1">
                <Waveform
                  levels={waveLevels}
                  progress={previewPlaying || previewProgress > 0 ? previewProgress : 1}
                />
                <div className="flex items-center justify-between px-0.5">
                  <span className="text-[10px] font-medium text-[var(--z-muted)]">
                    {voicePhase === "uploading"
                      ? "Sending…"
                      : "Preview — send or discard"}
                  </span>
                  <span className="text-[10px] font-semibold tabular-nums text-[var(--z-muted)]">
                    {formatClock((voiceDraft?.durationMs ?? 0) / 1000)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--z-accent)] text-[var(--z-ink-fg)] transition-transform hover:bg-[var(--z-accent-hover)] active:scale-95 disabled:opacity-50"
                aria-label="Send voice note"
                onClick={() => void sendVoice()}
              >
                {voicePhase === "uploading" ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--z-ink-fg)]/30 border-t-[var(--z-ink-fg)]" />
                ) : (
                  <ComposerIcon name="send" className="h-4 w-4" />
                )}
              </button>
            </>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitText();
          }}
          className="z-msg-composer-shell flex items-end gap-1 rounded-[26px] border border-[var(--z-border)] bg-[var(--z-bg)]/90 px-1.5 py-1.5"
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
            disabled={busy}
            className={[
              "z-icon-btn !h-9 !w-9 shrink-0",
              panel === "emoji"
                ? "!bg-[var(--z-accent-soft)] !text-[var(--z-accent-text)]"
                : "",
            ].join(" ")}
            aria-label="Emoji"
            aria-pressed={panel === "emoji"}
            onClick={() =>
              setPanel((p) => (p === "emoji" ? "none" : "emoji"))
            }
          >
            <ComposerIcon name="emoji" className="h-5 w-5" />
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
                idleTimer.current = window.setTimeout(
                  () => setTyping(false),
                  1500,
                );
              } else {
                if (idleTimer.current) window.clearTimeout(idleTimer.current);
                setTyping(false);
              }
            }}
            onFocus={() => {
              if (panel === "media") {
                stopPreview();
                setPanel("none");
              }
            }}
            onPaste={(e) => {
              const items = e.clipboardData?.items;
              if (!items) return;
              for (const item of Array.from(items)) {
                if (item.type.startsWith("image/")) {
                  const file = item.getAsFile();
                  if (file) {
                    e.preventDefault();
                    onPickImage(file);
                    break;
                  }
                }
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submitText();
              }
              if (e.key === "Escape" && stagedImage) {
                e.preventDefault();
                clearStagedImage();
                return;
              }
              if (e.key === "Escape" && panel !== "none") {
                setPanel("none");
              }
            }}
            maxLength={2200}
            placeholder={
              uploading
                ? "Uploading…"
                : stagedImage
                  ? "Add a caption…"
                  : "Message…"
            }
            autoComplete="off"
            disabled={busy}
            className="max-h-[120px] min-h-[36px] min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-sm leading-5 outline-none placeholder:text-[var(--z-muted)] disabled:opacity-50"
          />

          <div className="flex shrink-0 items-center gap-0.5 pb-0.5">
            {!canSend ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  className={[
                    "z-icon-btn !h-9 !w-9",
                    panel === "media"
                      ? "!bg-[var(--z-accent-soft)] !text-[var(--z-accent-text)]"
                      : "",
                  ].join(" ")}
                  aria-label="GIF, sticker, or music"
                  aria-pressed={panel === "media"}
                  onClick={() =>
                    setPanel((p) => (p === "media" ? "none" : "media"))
                  }
                >
                  <ComposerIcon name="media" className="h-5 w-5" />
                </button>
                {onSnap ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="z-icon-btn !h-9 !w-9"
                    aria-label="Send a snap"
                    onClick={onSnap}
                  >
                    <CameraIcon size={20} />
                  </button>
                ) : null}
                <div className="relative">
                  <button
                    type="button"
                    disabled={busy}
                    className={["z-icon-btn !h-9 !w-9", playOpen ? "!bg-[var(--z-accent-soft)] !text-[var(--z-accent-text)]" : ""].join(" ")}
                    aria-label="Polls and games"
                    aria-expanded={playOpen}
                    onClick={() => setPlayOpen((v) => !v)}
                  >
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M5 20V10M12 20V4M19 20v-7" /></svg>
                  </button>
                  {playOpen ? (
                    <div className="absolute bottom-12 right-[-48px] z-30 w-[min(320px,86vw)] rounded-[22px] border border-[var(--z-border)] bg-[var(--z-surface)] p-2 shadow-[var(--z-shadow)] z-scale-in" role="dialog" aria-label="Polls and games">
                      {playMode === "poll" ? (
                        <QuickPollForm
                          onCancel={() => setPlayMode(null)}
                          onSubmit={(q, opts) => {
                            onSend({ type: "TEXT", text: pollText(q, opts) });
                            setPlayMode(null);
                            setPlayOpen(false);
                          }}
                        />
                      ) : (
                        <div className="grid gap-1">
                          <button type="button" onClick={() => setPlayMode("poll")} className="flex items-center gap-3 rounded-[16px] px-3 py-2.5 text-left hover:bg-[var(--z-hover)]">
                            <span aria-hidden className="text-[20px]">📊</span>
                            <span><span className="block text-[14px] font-semibold">Quick poll</span><span className="block text-[12px] text-[var(--z-muted)]">Everyone votes with one tap</span></span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onSend({ type: "TEXT", text: rpsText() });
                              setPlayOpen(false);
                            }}
                            className="flex items-center gap-3 rounded-[16px] px-3 py-2.5 text-left hover:bg-[var(--z-hover)]"
                          >
                            <span aria-hidden className="text-[20px]">✊</span>
                            <span><span className="block text-[14px] font-semibold">Rock Paper Scissors</span><span className="block text-[12px] text-[var(--z-muted)]">Challenge the chat</span></span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  className="z-icon-btn !h-9 !w-9"
                  aria-label="Attach photo"
                  onClick={() => fileRef.current?.click()}
                >
                  <ComposerIcon name="image" className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--z-muted)] transition-colors hover:bg-[var(--z-hover)] hover:text-[var(--z-accent-text)]"
                  aria-label="Record voice"
                  onClick={() => void startRecording()}
                >
                  <ComposerIcon name="mic" className="h-5 w-5" />
                </button>
              </>
            ) : (
              <button
                type="submit"
                className="z-msg-send-pop inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--z-accent)] text-[var(--z-ink-fg)] transition-transform hover:bg-[var(--z-accent-hover)] active:scale-95"
                aria-label="Send"
              >
                <ComposerIcon name="send" className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
