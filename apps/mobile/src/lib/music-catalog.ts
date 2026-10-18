/** Attribution-friendly stub catalog (no licensing wall). */

export type MusicTrack = {
  id: string;
  title: string;
  artist: string;
  /** Optional remote preview for in-compose listen. */
  previewUrl?: string;
  /** Set for searched tracks (Deezer / iTunes). */
  source?: "deezer" | "itunes";
  artworkUrl?: string | null;
  /** Durable URL once imported into Zynon storage (saved on the reel). */
  audioUrl?: string;
};

/** Public demo MP3s (SoundHelix) for preview only — titles are Zynon labels. */
const DEMO = [
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3",
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3",
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3",
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3",
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3",
  "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3",
] as const;

export const MUSIC_CATALOG: MusicTrack[] = [
  { id: "original", title: "Original audio", artist: "Your clip" },
  {
    id: "pulse",
    title: "Night Pulse",
    artist: "Zynon Sounds",
    previewUrl: DEMO[0],
  },
  {
    id: "horizon",
    title: "Open Horizon",
    artist: "Zynon Sounds",
    previewUrl: DEMO[1],
  },
  {
    id: "drift",
    title: "Soft Drift",
    artist: "Studio North",
    previewUrl: DEMO[2],
  },
  {
    id: "chrome",
    title: "Chrome Steps",
    artist: "Metro Lab",
    previewUrl: DEMO[3],
  },
  {
    id: "amber",
    title: "Amber Hour",
    artist: "Field Notes",
    previewUrl: DEMO[4],
  },
  {
    id: "signal",
    title: "City Signal",
    artist: "Metro Lab",
    previewUrl: DEMO[5],
  },
  {
    id: "tide",
    title: "Low Tide",
    artist: "Studio North",
    previewUrl: DEMO[6],
  },
  {
    id: "flare",
    title: "Lens Flare",
    artist: "Field Notes",
    previewUrl: DEMO[7],
  },
  {
    id: "relay",
    title: "Late Relay",
    artist: "Zynon Sounds",
    previewUrl: DEMO[8],
  },
];

export function trackLabel(track: MusicTrack) {
  return track.id === "original"
    ? track.title
    : `${track.title} · ${track.artist}`;
}
