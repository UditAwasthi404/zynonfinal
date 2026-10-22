"use client";

/**
 * Local video lab powered by FFmpeg.wasm — trim, mute, compress, convert,
 * speed. Same stack referenced by browser CapCut-style tools.
 */
import { friendlyError } from "@/lib/api";
import { useEffect, useRef, useState } from "react";
import { fetchFile } from "@ffmpeg/util";
import { extForMime, getFFmpeg } from "@/lib/ffmpeg-client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type Job =
  | "trim"
  | "mute"
  | "compress"
  | "webm"
  | "speed05"
  | "speed15"
  | "speed20";

export function FfmpegVideoLab({
  file,
  onExport,
  onCancel,
}: {
  file: File;
  onExport: (next: File) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [preview, setPreview] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [ready, setReady] = useState(false);
  const [loadingCore, setLoadingCore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [log, setLog] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    let cancelled = false;
    setLoadingCore(true);
    void getFFmpeg((msg) => {
      if (!cancelled) setLog(msg.slice(0, 120));
    })
      .then((ff) => {
        if (cancelled) return;
        ff.on("progress", ({ progress: p }) => {
          if (!cancelled) setProgress(Math.round((p || 0) * 100));
        });
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setError(t("Could not load FFmpeg engine in this browser."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCore(false);
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function run(job: Job) {
    setBusy(true);
    setError(null);
    setProgress(0);
    try {
      const ff = await getFFmpeg((msg) => setLog(msg.slice(0, 120)));
      const inExt = extForMime(file.type);
      const input = `input.${inExt}`;
      await ff.writeFile(input, await fetchFile(file));

      let outName = "output.mp4";
      let outMime = "video/mp4";
      let args: string[] = [];

      if (job === "trim") {
        const from = Math.max(0, start);
        const to = Math.max(from + 0.2, end || duration);
        outName = "trim.mp4";
        args = [
          "-ss",
          from.toFixed(2),
          "-to",
          to.toFixed(2),
          "-i",
          input,
          "-c",
          "copy",
          outName,
        ];
      } else if (job === "mute") {
        outName = "mute.mp4";
        args = ["-i", input, "-c", "copy", "-an", outName];
      } else if (job === "compress") {
        outName = "compress.mp4";
        args = [
          "-i",
          input,
          "-vf",
          "scale='min(1280,iw)':-2",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "28",
          "-c:a",
          "aac",
          "-b:a",
          "96k",
          outName,
        ];
      } else if (job === "webm") {
        outName = "out.webm";
        outMime = "video/webm";
        args = [
          "-i",
          input,
          "-c:v",
          "libvpx-vp9",
          "-b:v",
          "0",
          "-crf",
          "35",
          "-c:a",
          "libopus",
          outName,
        ];
      } else {
        const rate =
          job === "speed05" ? "0.5" : job === "speed15" ? "1.5" : "2.0";
        const atempo =
          job === "speed05" ? "0.5" : job === "speed15" ? "1.5" : "2.0";
        outName = `speed.mp4`;
        args = [
          "-i",
          input,
          "-filter_complex",
          `[0:v]setpts=PTS/${rate}[v];[0:a]atempo=${atempo}[a]`,
          "-map",
          "[v]",
          "-map",
          "[a]",
          outName,
        ];
      }

      await ff.exec(args);
      const data = await ff.readFile(outName);
      const raw =
        data instanceof Uint8Array
          ? data
          : new TextEncoder().encode(String(data));
      const copy = new Uint8Array(raw.byteLength);
      copy.set(raw);
      const blob = new Blob([copy.buffer], { type: outMime });
      const name =
        file.name.replace(/\.[^.]+$/, "") +
        `-${job}.${outMime.includes("webm") ? "webm" : "mp4"}`;
      onExport(new File([blob], name, { type: outMime }));
      await ff.deleteFile(input).catch(() => undefined);
      await ff.deleteFile(outName).catch(() => undefined);
    } catch (err) {
      setError(friendlyError(err, t("Video processing failed")));
    } finally {
      setBusy(false);
    }
  }

  const actions: { id: Job; label: string; hint: string }[] = [
    { id: "trim", label: t("Trim"), hint: t("Cut start → end") },
    { id: "mute", label: t("Mute"), hint: t("Strip audio") },
    { id: "compress", label: t("Compress"), hint: t("Smaller MP4") },
    { id: "webm", label: t("To WebM"), hint: t("VP9 convert") },
    { id: "speed05", label: "0.5×", hint: t("Slow motion") },
    { id: "speed15", label: "1.5×", hint: t("Faster") },
    { id: "speed20", label: "2×", hint: t("Double speed") },
  ];

  return (
    <div className="space-y-3">
      <div>
        <p className="z-glyph">FFmpeg lab</p>
        <p className="text-[10px] text-[var(--z-muted)]">
          {t("100% local · WebAssembly · no upload")}
        </p>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-[var(--z-border)] bg-black">
        {preview ? (
          <video
            key={preview}
            ref={videoRef}
            src={preview}
            className="mx-auto max-h-[42dvh] w-full object-contain"
            controls
            playsInline
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              setDuration(d);
              setStart(0);
              setEnd(d);
            }}
          />
        ) : (
          <div className="flex h-[24dvh] items-center justify-center">
            <Spinner size="sm" />
          </div>
        )}
      </div>

      <div className="space-y-2 rounded-[12px] border border-[var(--z-border)] bg-[var(--z-surface)] p-3">
        <label className="block text-[11px] font-semibold text-[var(--z-muted)]">
          {t("Start")} · {start.toFixed(1)}s
          <input
            type="range"
            min={0}
            max={Math.max(duration, 0.1)}
            step={0.1}
            value={start}
            onChange={(e) => {
              const v = Number(e.target.value);
              setStart(Math.min(v, end - 0.2));
              if (videoRef.current) videoRef.current.currentTime = v;
            }}
            className="mt-1 w-full"
          />
        </label>
        <label className="block text-[11px] font-semibold text-[var(--z-muted)]">
          {t("End")} · {end.toFixed(1)}s
          <input
            type="range"
            min={0}
            max={Math.max(duration, 0.1)}
            step={0.1}
            value={end}
            onChange={(e) => setEnd(Math.max(Number(e.target.value), start + 0.2))}
            className="mt-1 w-full"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {actions.map((a) => (
          <button
            key={a.id}
            type="button"
            disabled={!ready || busy}
            onClick={() => void run(a.id)}
            className="rounded-[10px] border border-[var(--z-border)] px-2.5 py-2 text-left hover:border-[var(--z-border-strong)] disabled:opacity-40"
          >
            <span className="block text-[12px] font-semibold">{a.label}</span>
            <span className="block text-[10px] text-[var(--z-muted)]">{a.hint}</span>
          </button>
        ))}
      </div>

      {(loadingCore || busy) && (
        <div className="flex items-center gap-2 text-[12px] text-[var(--z-muted)]">
          <Spinner size="sm" />
          <span>
            {loadingCore
              ? t("Loading FFmpeg core…")
              : `${t("Processing")} ${progress}%`}
          </span>
        </div>
      )}
      {log ? (
        <p className="truncate font-mono text-[10px] text-[var(--z-muted)]">{log}</p>
      ) : null}
      {error ? <p className="text-[12px] text-[var(--z-danger)]">{error}</p> : null}

      <div className="flex justify-between">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t("Back")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={busy}
          onClick={onCancel}
        >
          {t("Keep original")}
        </Button>
      </div>
    </div>
  );
}
