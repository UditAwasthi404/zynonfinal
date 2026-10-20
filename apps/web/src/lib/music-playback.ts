"use client";

/**
 * One-at-a-time music playback across the app.
 *
 * - `claimPlayback(el)` pauses whatever other <audio> was playing.
 * - `previewAudio()` is a single shared element used for quick result
 *   previews in pickers, so tapping play on another row stops the last one.
 */

let current: HTMLAudioElement | null = null;
let shared: HTMLAudioElement | null = null;
let sharedKey: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const fn of listeners) fn();
}

export function claimPlayback(el: HTMLAudioElement) {
  if (current && current !== el && !current.paused) current.pause();
  current = el;
}

export function releasePlayback(el: HTMLAudioElement) {
  if (current === el) current = null;
}

/** True for URLs that send CORS headers (needed for Web Audio analysers). */
export function isCorsAudio(url: string) {
  return /^https:\/\//i.test(url);
}

function ensureShared(): HTMLAudioElement {
  if (shared) return shared;
  const el = new Audio();
  el.preload = "none";
  const sync = () => emit();
  el.addEventListener("play", sync);
  el.addEventListener("pause", sync);
  el.addEventListener("ended", () => {
    sharedKey = null;
    emit();
  });
  el.addEventListener("error", () => {
    sharedKey = null;
    emit();
  });
  shared = el;
  return el;
}

/** Key (track id) of the shared preview currently playing, if any. */
export function playingPreviewKey(): string | null {
  return shared && !shared.paused ? sharedKey : null;
}

export function subscribePreview(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Toggle a preview on the shared element. Resolves once play() settles. */
export async function togglePreview(key: string, url: string) {
  const el = ensureShared();
  if (sharedKey === key && !el.paused) {
    el.pause();
    return;
  }
  if (sharedKey !== key) {
    el.pause();
    el.src = url;
    sharedKey = key;
  }
  claimPlayback(el);
  emit();
  try {
    await el.play();
  } catch (err) {
    sharedKey = null;
    emit();
    throw err;
  }
}

export function stopPreview() {
  if (shared && !shared.paused) shared.pause();
  sharedKey = null;
  emit();
}

/* ------------------------------------------------------------------ */
/* Instagram-style autoplay music (feed posts, stories)               */
/* ------------------------------------------------------------------ */

const SOUND_KEY = "zynon.music.sound";

export type AutoMusicState = {
  /** Id of the post / story whose song is loaded. */
  owner: string | null;
  playing: boolean;
  /** Sound preference (persisted). false = muted. */
  soundOn: boolean;
  /** Browser refused unmuted autoplay — waiting for a tap. */
  blocked: boolean;
};

let auto: HTMLAudioElement | null = null;
let autoState: AutoMusicState = {
  owner: null,
  playing: false,
  soundOn: false,
  blocked: false,
};
let soundLoaded = false;
let gestureHooked = false;
const autoListeners = new Set<() => void>();

const SERVER_STATE: AutoMusicState = {
  owner: null,
  playing: false,
  soundOn: false,
  blocked: false,
};

function setAuto(patch: Partial<AutoMusicState>) {
  autoState = { ...autoState, ...patch };
  for (const fn of autoListeners) fn();
}

function loadSoundPref() {
  if (soundLoaded || typeof window === "undefined") return;
  soundLoaded = true;
  try {
    autoState = {
      ...autoState,
      // Default ON: we try sound, fall back to muted + "Tap for sound" if
      // the browser blocks it, then unmute on the first gesture.
      soundOn: window.localStorage.getItem(SOUND_KEY) !== "0",
    };
  } catch {
    /* private mode */
  }
}

/** First real user gesture lets us unmute (browser autoplay policy). */
function hookFirstGesture() {
  if (gestureHooked || typeof document === "undefined") return;
  gestureHooked = true;
  const onGesture = () => {
    document.removeEventListener("pointerdown", onGesture, true);
    document.removeEventListener("keydown", onGesture, true);
    document.removeEventListener("touchend", onGesture, true);
    if (auto && autoState.blocked && autoState.soundOn && autoState.owner) {
      auto.muted = false;
      void auto
        .play()
        .then(() => setAuto({ blocked: false, playing: true }))
        .catch(() => undefined);
    }
  };
  document.addEventListener("pointerdown", onGesture, true);
  document.addEventListener("keydown", onGesture, true);
  document.addEventListener("touchend", onGesture, true);
}

function ensureAuto(): HTMLAudioElement {
  if (auto) return auto;
  const el = new Audio();
  el.loop = true;
  el.preload = "auto";
  el.addEventListener("play", () => setAuto({ playing: true }));
  el.addEventListener("pause", () => setAuto({ playing: false }));
  auto = el;
  return el;
}

export function getAutoMusicState(): AutoMusicState {
  loadSoundPref();
  return autoState;
}

export function getAutoMusicServerState(): AutoMusicState {
  return SERVER_STATE;
}

export function subscribeAutoMusic(fn: () => void) {
  autoListeners.add(fn);
  return () => {
    autoListeners.delete(fn);
  };
}

/**
 * Start (or keep) looping `url` for `owner`. Plays unmuted when the user
 * opted into sound; if the browser blocks that, falls back to muted and
 * flags `blocked` so the UI can show "Tap for sound".
 */
export async function playAutoMusic(owner: string, url: string) {
  loadSoundPref();
  hookFirstGesture();
  const el = ensureAuto();
  if (autoState.owner !== owner || el.dataset.src !== url) {
    el.pause();
    el.src = url;
    el.dataset.src = url;
    el.currentTime = 0;
    setAuto({ owner, blocked: false });
  }
  claimPlayback(el);
  el.muted = !autoState.soundOn;
  try {
    await el.play();
    if (autoState.owner === owner) setAuto({ blocked: false });
  } catch {
    if (autoState.owner !== owner) return;
    // Unmuted autoplay refused → keep the song running muted until a tap.
    el.muted = true;
    try {
      await el.play();
    } catch {
      /* fully blocked (rare) */
    }
    if (autoState.owner === owner) setAuto({ blocked: autoState.soundOn });
  }
}

/** Pause the song if `owner` still holds it (scrolled away / story changed). */
export function stopAutoMusic(owner: string) {
  if (!auto || autoState.owner !== owner) return;
  auto.pause();
  setAuto({ owner: null, playing: false, blocked: false });
}

/** User toggled sound (a gesture, so unmuted play is allowed). */
export function setAutoMusicSound(on: boolean) {
  loadSoundPref();
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
  setAuto({ soundOn: on, blocked: false });
  if (!auto) return;
  auto.muted = !on;
  if (!on) return;
  // Unmute mid-playback (was playing muted after autoplay block) or resume.
  claimPlayback(auto);
  if (autoState.owner) {
    void auto.play().catch(() => undefined);
  }
}
