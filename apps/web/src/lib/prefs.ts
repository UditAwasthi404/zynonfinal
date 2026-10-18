/**
 * Device-local display preferences (Settings → Accessibility / Data usage).
 * Stored in localStorage and applied to <html> by the boot script in
 * app/layout.tsx so there is no flash on load.
 */
export type DevicePref = "dataSaver" | "autoplay" | "reduceMotion" | "largeText" | "highContrast";

const KEY: Record<DevicePref, string> = {
  dataSaver: "zynon.dataSaver",
  autoplay: "zynon.autoplay",
  reduceMotion: "zynon.reduceMotion",
  largeText: "zynon.largeText",
  highContrast: "zynon.highContrast",
};

const DEFAULTS: Record<DevicePref, boolean> = {
  dataSaver: false,
  autoplay: true,
  reduceMotion: false,
  largeText: false,
  highContrast: false,
};

const HTML_CLASS: Partial<Record<DevicePref, string>> = {
  reduceMotion: "z-reduce-motion",
  largeText: "z-large-text",
  highContrast: "z-high-contrast",
};

let cache: Partial<Record<DevicePref, boolean>> = {};

export function getPref(name: DevicePref): boolean {
  if (typeof window === "undefined") return DEFAULTS[name];
  if (name in cache) return cache[name] as boolean;
  let v = DEFAULTS[name];
  try {
    const raw = localStorage.getItem(KEY[name]);
    if (raw === "1") v = true;
    else if (raw === "0") v = false;
  } catch {
    /* private mode */
  }
  cache[name] = v;
  return v;
}

export function setPref(name: DevicePref, value: boolean) {
  cache = { ...cache, [name]: value };
  try {
    localStorage.setItem(KEY[name], value ? "1" : "0");
  } catch {
    /* ignore */
  }
  const cls = HTML_CLASS[name];
  if (cls) document.documentElement.classList.toggle(cls, value);
  window.dispatchEvent(new CustomEvent("z-prefs", { detail: { name, value } }));
}

/** Inline boot script: applies html classes before first paint. */
export const prefsBootScript = `
(function () {
  try {
    var m = ${JSON.stringify(
      Object.fromEntries(
        Object.entries(HTML_CLASS).map(([k, cls]) => [KEY[k as DevicePref], cls]),
      ),
    )};
    for (var k in m) {
      if (localStorage.getItem(k) === "1") document.documentElement.classList.add(m[k]);
    }
  } catch (e) {}
})();
`;

export function subscribePrefs(cb: () => void) {
  window.addEventListener("z-prefs", cb);
  return () => window.removeEventListener("z-prefs", cb);
}

export function prefDefault(name: DevicePref) {
  return DEFAULTS[name];
}
