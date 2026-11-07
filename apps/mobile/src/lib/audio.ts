/**
 * Thin wrappers around expo-audio (replaces deprecated expo-av).
 *
 * expo-router evaluates every route at startup, and the feed imports this
 * module. Loading the native module on import used to crash the whole app
 * when the binary was missing or failed to initialize. It is loaded on first
 * use instead, and callers already treat playback as optional.
 */
import type { AudioPlayer, AudioRecorder } from "expo-audio";

type AudioMod = typeof import("expo-audio");

let loaded: AudioMod | null | undefined;

function audio(): AudioMod | null {
  if (loaded !== undefined) return loaded;
  try {
    // Lazy require so a missing native module cannot crash startup.
    loaded = require("expo-audio") as AudioMod;
  } catch {
    loaded = null;
  }
  return loaded;
}

function unavailable(): never {
  throw new Error("Audio is unavailable on this device.");
}

export const RecordingPresets = {
  get HIGH_QUALITY() {
    const mod = audio();
    if (!mod) unavailable();
    return mod.RecordingPresets.HIGH_QUALITY;
  },
  get LOW_QUALITY() {
    const mod = audio();
    if (!mod) unavailable();
    return mod.RecordingPresets.LOW_QUALITY;
  },
};

export async function requestRecordingPermissionsAsync() {
  const mod = audio();
  if (!mod) {
    return {
      granted: false,
      status: "denied" as const,
      canAskAgain: false,
      expires: "never" as const,
    };
  }
  return mod.requestRecordingPermissionsAsync();
}

export type PlayerHandle = AudioPlayer;

export async function setPlaybackMode() {
  const mod = audio();
  if (!mod) unavailable();
  await mod.setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: false,
  });
}

export async function setRecordingMode() {
  const mod = audio();
  if (!mod) unavailable();
  await mod.setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: true,
  });
}

/** Create a player that must be released with {@link releasePlayer}. */
export function createPlayer(
  uri: string,
  opts?: { loop?: boolean; muted?: boolean; autoPlay?: boolean },
): AudioPlayer {
  const mod = audio();
  if (!mod) unavailable();
  const player = mod.createAudioPlayer({ uri });
  player.loop = opts?.loop ?? false;
  player.muted = opts?.muted ?? false;
  if (opts?.autoPlay !== false) {
    try {
      player.play();
    } catch {
      /* source may not be ready yet */
    }
  }
  return player;
}

export function releasePlayer(player: AudioPlayer | null | undefined) {
  if (!player) return;
  try {
    player.pause();
  } catch {
    /* ignore */
  }
  try {
    player.remove();
  } catch {
    /* ignore */
  }
}

export function onPlaybackFinished(
  player: AudioPlayer,
  cb: () => void,
): { remove: () => void } {
  return player.addListener("playbackStatusUpdate", (status) => {
    if (status.didJustFinish) cb();
  });
}

export function createRecorder(
  options: ConstructorParameters<AudioMod["AudioModule"]["AudioRecorder"]>[0] = RecordingPresets.HIGH_QUALITY,
): AudioRecorder {
  const mod = audio();
  if (!mod) unavailable();
  return new mod.AudioModule.AudioRecorder(options);
}
