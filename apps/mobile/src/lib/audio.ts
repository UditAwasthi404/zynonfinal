/**
 * Thin wrappers around expo-audio (replaces deprecated expo-av).
 */
import {
  AudioModule,
  createAudioPlayer,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  RecordingPresets,
  type AudioPlayer,
  type AudioRecorder,
} from "expo-audio";

export { RecordingPresets, requestRecordingPermissionsAsync };

export type PlayerHandle = AudioPlayer;

export async function setPlaybackMode() {
  await setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: false,
  });
}

export async function setRecordingMode() {
  await setAudioModeAsync({
    playsInSilentMode: true,
    allowsRecording: true,
  });
}

/** Create a player that must be released with {@link releasePlayer}. */
export function createPlayer(
  uri: string,
  opts?: { loop?: boolean; muted?: boolean; autoPlay?: boolean },
): AudioPlayer {
  const player = createAudioPlayer({ uri });
  player.loop = opts?.loop ?? false;
  player.muted = opts?.muted ?? false;
  if (opts?.autoPlay !== false) player.play();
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
  options: ConstructorParameters<typeof AudioModule.AudioRecorder>[0] = RecordingPresets.HIGH_QUALITY,
): AudioRecorder {
  return new AudioModule.AudioRecorder(options);
}
