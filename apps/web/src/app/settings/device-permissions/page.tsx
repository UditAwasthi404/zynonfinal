"use client";

import { useCallback, useEffect, useState } from "react";
import {
  SettingsCard,
  SettingsHint,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";

type PermState = "granted" | "denied" | "prompt" | "unsupported";
type Key = "camera" | "microphone" | "notifications" | "geolocation";

const ROWS: { key: Key; title: string; why: string }[] = [
  { key: "camera", title: "Camera", why: "Take photos for posts, stories and Real, and make video calls." },
  { key: "microphone", title: "Microphone", why: "Record voice messages, video and audio calls." },
  { key: "notifications", title: "Notifications", why: "Get alerts for messages, likes and follows." },
  { key: "geolocation", title: "Location", why: "Add places to posts and share your location on the Friend Map." },
];

async function query(key: Key): Promise<PermState> {
  if (key === "notifications" && typeof Notification !== "undefined") {
    return Notification.permission === "default" ? "prompt" : (Notification.permission as PermState);
  }
  try {
    const r = await navigator.permissions.query({ name: key as PermissionName });
    return r.state as PermState;
  } catch {
    return "unsupported";
  }
}

async function ask(key: Key) {
  if (key === "notifications") {
    await Notification.requestPermission();
    return;
  }
  if (key === "geolocation") {
    await new Promise<void>((resolve) =>
      navigator.geolocation.getCurrentPosition(() => resolve(), () => resolve(), { timeout: 10000 }),
    );
    return;
  }
  const stream = await navigator.mediaDevices
    .getUserMedia(key === "camera" ? { video: true } : { audio: true })
    .catch(() => null);
  stream?.getTracks().forEach((tr) => tr.stop());
}

export default function DevicePermissionsPage() {
  const t = useT();
  const [states, setStates] = useState<Partial<Record<Key, PermState>>>({});

  const refresh = useCallback(() => {
    return Promise.all(ROWS.map(async (r) => [r.key, await query(r.key)] as const)).then((pairs) =>
      setStates(Object.fromEntries(pairs)),
    );
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all(ROWS.map(async (r) => [r.key, await query(r.key)] as const)).then((pairs) => {
      if (alive) setStates(Object.fromEntries(pairs));
    });
    return () => {
      alive = false;
    };
  }, []);

  const label = (s?: PermState) =>
    s === "granted" ? t("Allowed") : s === "denied" ? t("Blocked") : s === "prompt" ? t("Not set") : s === "unsupported" ? t("Not available") : "…";

  return (
    <SettingsPage
      title="Device permissions"
      description="See what Zynon can access on this device and turn on what you need."
    >
      <SettingsSection title="This browser">
        <SettingsCard>
          {ROWS.map((r) => {
            const s = states[r.key];
            return (
              <div
                key={r.key}
                data-testid={`perm-${r.key}`}
                className="flex items-center gap-4 border-b border-[var(--z-border)] px-4 py-4 last:border-b-0 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-[var(--z-text)]">{t(r.title)}</p>
                  <p className="mt-0.5 text-sm text-[var(--z-muted)]">{t(r.why)}</p>
                </div>
                {s === "prompt" ? (
                  <Button size="sm" onClick={() => void ask(r.key).then(refresh)}>
                    {t("Allow")}
                  </Button>
                ) : (
                  <span
                    className={[
                      "shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold",
                      s === "granted"
                        ? "bg-emerald-500/15 text-emerald-600"
                        : s === "denied"
                          ? "bg-red-500/15 text-red-600"
                          : "bg-[var(--z-surface-soft)] text-[var(--z-muted)]",
                    ].join(" ")}
                  >
                    {label(s)}
                  </span>
                )}
              </div>
            );
          })}
        </SettingsCard>
      </SettingsSection>
      <SettingsHint>
        {t("To turn off a permission, or allow one you blocked, use your browser’s site settings (the icon next to the address bar).")}
      </SettingsHint>
    </SettingsPage>
  );
}
