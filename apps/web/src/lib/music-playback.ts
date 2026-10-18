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
