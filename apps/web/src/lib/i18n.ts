"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
/**
 * Tiny client i18n. Strings are keyed by their English text so untranslated
 * copy falls back to English. The Hindi dictionary (~25 KB gzipped) is a
 * separate chunk fetched only when Hindi is selected, so English sessions
 * never download it.
 */
export type Locale = "en" | "hi";
export const LOCALES: { id: Locale; label: string; native: string }[] = [
  { id: "en", label: "English", native: "English" },
  { id: "hi", label: "Hindi", native: "हिन्दी" },
];

const KEY = "z-locale";
const listeners = new Set<() => void>();

let HI: Record<string, string> | null = null;
let hiLoading = false;

function emit() {
  for (const l of listeners) l();
}

function ensureHi() {
  if (HI || hiLoading || typeof window === "undefined") return;
  hiLoading = true;
  import("./i18n-hi")
    .then((m) => {
      HI = m.HI;
      emit();
    })
    .catch(() => {
      hiLoading = false;
    });
}

function read(): Locale {
  try {
    return localStorage.getItem(KEY) === "hi" ? "hi" : "en";
  } catch {
    return "en";
  }
}

export function getLocale(): Locale {
  return typeof window === "undefined" ? "en" : read();
}

export function setLocale(next: Locale) {
  try {
    localStorage.setItem(KEY, next);
    document.cookie = `${KEY}=${next}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    /* private mode */
  }
  document.documentElement.lang = next;
  if (next === "hi") ensureHi();
  emit();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  if (read() === "hi") ensureHi();
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getLocale, () => "en");
}

/** Locale plus whether its dictionary is ready, so `t` refreshes on load. */
function snapshot() {
  const l = getLocale();
  return l === "hi" && !HI ? "hi:pending" : l;
}

// Start fetching early for returning Hindi users.
if (typeof window !== "undefined" && read() === "hi") ensureHi();

type Vars = Record<string, string | number>;

export function translate(locale: Locale, text: string, vars?: Vars) {
  let out = locale === "hi" ? (HI?.[text] ?? text) : text;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}

/** `const t = useT(); t("Home")`, `t("{name} liked your post", { name })`. */
export function useT() {
  const snap = useSyncExternalStore(subscribe, snapshot, () => "en");
  return useCallback(
    (text: string, vars?: Vars) =>
      translate(snap === "en" ? "en" : "hi", text, vars),
    [snap],
  );
}

/** Keeps <html lang> in sync after hydration. */
export function useHtmlLang() {
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
}
