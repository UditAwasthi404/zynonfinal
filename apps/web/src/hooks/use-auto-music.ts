"use client";

import { useEffect, useSyncExternalStore } from "react";
import { mediaUrl } from "@/lib/media-url";
import {
  getAutoMusicServerState,
  getAutoMusicState,
  playAutoMusic,
  setAutoMusicSound,
  stopAutoMusic,
  subscribeAutoMusic,
} from "@/lib/music-playback";

/**
 * Loop `audioUrl` while `active` (card ≥60% on screen / story shown).
 * One song app-wide; sound preference is global + persisted.
 */
export function useAutoMusic(
  owner: string,
  audioUrl: string | null | undefined,
  active: boolean,
) {
  const state = useSyncExternalStore(
    subscribeAutoMusic,
    getAutoMusicState,
    getAutoMusicServerState,
  );
  const src = audioUrl ? mediaUrl(audioUrl) : "";

  useEffect(() => {
    if (!src || !active) return;
    if (typeof document !== "undefined" && document.hidden) return;
    void playAutoMusic(owner, src);
    return () => stopAutoMusic(owner);
  }, [owner, src, active]);

  useEffect(() => {
    if (!src || !active) return;
    function onVis() {
      if (document.hidden) stopAutoMusic(owner);
      else void playAutoMusic(owner, src);
    }
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [owner, src, active]);

  const mine = state.owner === owner;
  const blocked = mine && state.blocked;
  return {
    hasMusic: Boolean(src),
    playing: mine && state.playing,
    soundOn: state.soundOn,
    blocked,
    /** Tap-for-sound / unmute when blocked; otherwise flip mute. */
    toggleSound: () => {
      if (blocked || !state.soundOn) setAutoMusicSound(true);
      else setAutoMusicSound(false);
    },
    enableSound: () => setAutoMusicSound(true),
  };
}
