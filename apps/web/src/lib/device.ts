import type { DevicePayload } from "./types";

const DEVICE_KEY = "zynon.deviceId";

function createId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `web_${Math.random().toString(36).slice(2)}_${Date.now()}`;
}

export function getOrCreateDeviceId(): string {
  const existing = localStorage.getItem(DEVICE_KEY);
  if (existing) return existing;
  const id = createId();
  localStorage.setItem(DEVICE_KEY, id);
  return id;
}

function shortOsLabel() {
  if (typeof navigator === "undefined") return "Web";
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macOS";
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS";
  if (/Linux/i.test(ua)) return "Linux";
  return (navigator.platform || "Web").slice(0, 64);
}

export function getDevicePayload(): DevicePayload {
  const osVersion = shortOsLabel();

  return {
    deviceId: getOrCreateDeviceId(),
    name: `Zynon Web · ${osVersion}`.slice(0, 120),
    platform: "WEB",
    osVersion,
    appVersion: "web-1.0.0",
  };
}
