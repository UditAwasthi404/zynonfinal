"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { HI } from "./i18n-hi";

/**
 * Tiny client i18n. Strings are keyed by their English text so untranslated
 * copy falls back to English. Bundled dictionary, no external service.
 */
export type Locale = "en" | "hi";
export const LOCALES: { id: Locale; label: string; native: string }[] = [
  { id: "en", label: "English", native: "English" },
  { id: "hi", label: "Hindi", native: "हिन्दी" },
];

const KEY = "z-locale";
const listeners = new Set<() => void>();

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
  for (const l of listeners) l();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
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

type Vars = Record<string, string | number>;

export function translate(locale: Locale, text: string, vars?: Vars) {
  let out = locale === "hi" ? (HI[text] ?? text) : text;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}

/** `const t = useT(); t("Home")`, `t("{name} liked your post", { name })`. */
export function useT() {
  const locale = useLocale();
  return useCallback((text: string, vars?: Vars) => translate(locale, text, vars), [locale]);
}

/** Keeps <html lang> in sync after hydration. */
export function useHtmlLang() {
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
}
