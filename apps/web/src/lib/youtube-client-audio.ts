/**
 * Browser-only YouTube audio resolve (no backend yt-dlp).
 * Uses public Piped / Invidious-compatible stream APIs from the client.
 */

export type ResolvedAudio = {
  videoId: string;
  url: string;
  mimeType: string;
  quality: string;
};

const PIPED_INSTANCES = [
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.adminforge.de",
  "https://pipedapi.reallyaweso.me",
  "https://api.piped.private.coffee",
];

function extractVideoId(input: string): string | null {
  const raw = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return url.pathname.slice(1).slice(0, 11) || null;
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      const v = url.searchParams.get("v");
      if (v) return v;
      const m = url.pathname.match(/\/(?:embed|shorts|v)\/([a-zA-Z0-9_-]{11})/);
      if (m?.[1]) return m[1];
    }
  } catch {
    /* ignore */
  }
  return null;
}

type PipedStream = {
  url?: string;
  mimeType?: string;
  quality?: string;
  bitrate?: number;
  contentLength?: number;
  audioStreams?: PipedStream[];
  videoStreams?: PipedStream[];
};

async function resolveViaPiped(
  base: string,
  videoId: string,
): Promise<ResolvedAudio | null> {
  const res = await fetch(`${base}/streams/${encodeURIComponent(videoId)}`, {
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as PipedStream;
  const streams = [...(data.audioStreams ?? [])].filter((s) => s.url);
  if (!streams.length) return null;
  streams.sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0));
  const best = streams[0]!;
  return {
    videoId,
    url: best.url!,
    mimeType: best.mimeType ?? "audio/mp4",
    quality: best.quality ?? "audio",
  };
}

/** Resolve a playable audio URL for a YouTube video id or watch URL (client-only). */
export async function resolveYoutubeAudio(
  videoIdOrUrl: string,
): Promise<ResolvedAudio> {
  const videoId = extractVideoId(videoIdOrUrl);
  if (!videoId) throw new Error("Invalid YouTube link");

  const errors: string[] = [];
  for (const base of PIPED_INSTANCES) {
    try {
      const hit = await resolveViaPiped(base, videoId);
      if (hit) return hit;
      errors.push(`${base}: empty`);
    } catch (err) {
      errors.push(
        `${base}: ${err instanceof Error ? err.message : "failed"}`,
      );
    }
  }
  throw new Error(
    `Could not resolve audio in browser (${errors.slice(0, 2).join("; ")}). Try again shortly.`,
  );
}

/** Fetch the stream and trigger a local file download (browser only). */
export async function downloadYoutubeAudioFile(
  videoIdOrUrl: string,
  fileBase = "zynon-track",
): Promise<void> {
  const resolved = await resolveYoutubeAudio(videoIdOrUrl);
  const res = await fetch(resolved.url, { mode: "cors" });
  if (!res.ok) throw new Error("Download blocked by stream host (CORS)");
  const blob = await res.blob();
  const ext = resolved.mimeType.includes("webm")
    ? "webm"
    : resolved.mimeType.includes("mp4") || resolved.mimeType.includes("m4a")
      ? "m4a"
      : "audio";
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = `${fileBase.replace(/[^\w.-]+/g, "_").slice(0, 60)}.${ext}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 4000);
}

export { extractVideoId };
