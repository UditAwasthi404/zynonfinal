/**
 * App-wide autoplay music (feed posts + stories), Instagram style:
 * one song at a time, looping, global mute that persists.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useSyncExternalStore } from "react";
import {
  createPlayer,
  releasePlayer,
  setPlaybackMode,
  type PlayerHandle,
} from "./audio";
import { mediaUrl } from "./config";

const SOUND_KEY = "zynon.music.sound";

export type AutoMusicState = {
  owner: string | null;
  playing: boolean;
  /** true = sound on (persisted). Starts on until the user mutes. */
  soundOn: boolean;
};

let state: AutoMusicState = { owner: null, playing: false, soundOn: true };
let sound: PlayerHandle | null = null;
let loadToken = 0;
const listeners = new Set<() => void>();

function set(patch: Partial<AutoMusicState>) {
  state = { ...state, ...patch };
  for (const fn of listeners) fn();
}

void AsyncStorage.getItem(SOUND_KEY)
  .then((v) => {
    if (v === "0" || v === "1") set({ soundOn: v === "1" });
  })
  .catch(() => undefined);

function unload() {
  const s = sound;
  sound = null;
  releasePlayer(s);
}

export async function playAutoMusic(owner: string, url: string) {
  if (state.owner === owner && sound) return;
  const token = ++loadToken;
  unload();
  set({ owner, playing: false });
  try {
    await setPlaybackMode();
    if (token !== loadToken) return;
    const player = createPlayer(mediaUrl(url), {
      loop: true,
      muted: !state.soundOn,
      autoPlay: true,
    });
    if (token !== loadToken) {
      releasePlayer(player);
      return;
    }
    sound = player;
    set({ playing: true });
  } catch {
    if (token === loadToken) set({ owner: null, playing: false });
  }
}

export function stopAutoMusic(owner: string) {
  if (state.owner !== owner) return;
  loadToken++;
  unload();
  set({ owner: null, playing: false });
}

export function setAutoMusicSound(on: boolean) {
  set({ soundOn: on });
  void AsyncStorage.setItem(SOUND_KEY, on ? "1" : "0").catch(() => undefined);
  if (sound) sound.muted = !on;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Loop `audioUrl` while `active` (post viewable / story shown). */
export function useAutoMusic(
  owner: string,
  audioUrl: string | null | undefined,
  active: boolean,
) {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => {
    if (!audioUrl || !active) return;
    void playAutoMusic(owner, audioUrl);
    return () => stopAutoMusic(owner);
  }, [owner, audioUrl, active]);
  return {
    playing: s.owner === owner && s.playing,
    soundOn: s.soundOn,
    toggleSound: () => setAutoMusicSound(!s.soundOn),
  };
}
