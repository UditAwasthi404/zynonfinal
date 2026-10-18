"use client";

import { useEffect, useState } from "react";
import {
  SettingsCard,
  SettingsHint,
  SettingsLinkRow,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { setPref, prefDefault, type DevicePref } from "@/lib/prefs";
import { useT } from "@/lib/i18n";

type Info = { usage: number | null; quota: number | null; persisted: boolean | null; installed: boolean };

function mb(n: number | null) {
  if (n == null) return "—";
  return n > 1024 * 1024 * 1024 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${(n / 1024 ** 2).toFixed(1)} MB`;
}

async function readInfo(): Promise<Info> {
  const est = await navigator.storage?.estimate?.().catch(() => null);
  const persisted = (await navigator.storage?.persisted?.().catch(() => null)) ?? null;
  return {
    usage: est?.usage ?? null,
    quota: est?.quota ?? null,
    persisted,
    installed: window.matchMedia?.("(display-mode: standalone)").matches ?? false,
  };
}

export default function WebsitePermissionsPage() {
  const t = useT();
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    let alive = true;
    void readInfo().then((i) => alive && setInfo(i));
    return () => {
      alive = false;
    };
  }, []);

  const keepData = async () => {
    const ok = await navigator.storage?.persist?.().catch(() => false);
    if (ok) toast.success(t("This browser will keep Zynon data"));
    else toast.error(t("Your browser didn’t allow persistent storage"));
    setInfo(await readInfo());
  };

  const resetPrefs = () => {
    (["dataSaver", "autoplay", "reduceMotion", "largeText", "highContrast"] as DevicePref[]).forEach((p) =>
      setPref(p, prefDefault(p)),
    );
    toast.success(t("Display preferences reset"));
  };

  return (
    <SettingsPage
      title="Website permissions"
      description="What Zynon stores and is allowed to do in this browser."
    >
      <SettingsSection title="Storage on this browser">
        <SettingsCard>
          <div className="divide-y divide-[var(--z-border)] text-sm">
            {[
              [t("Space used"), info ? mb(info.usage) : "…"],
              [t("Available"), info ? mb(info.quota) : "…"],
              [t("Persistent storage"), info?.persisted == null ? "—" : info.persisted ? t("On") : t("Off")],
              [t("Installed as app"), info ? (info.installed ? t("Yes") : t("No")) : "…"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between px-4 py-3 sm:px-5">
                <span className="text-[var(--z-muted)]">{k}</span>
                <span className="font-medium text-[var(--z-text)]">{v}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-[var(--z-border)] px-4 py-3 sm:px-5">
            {info && !info.persisted ? (
              <Button size="sm" onClick={() => void keepData()}>
                {t("Keep data on this device")}
              </Button>
            ) : null}
            <Button size="sm" variant="secondary" onClick={resetPrefs}>
              {t("Reset display preferences")}
            </Button>
          </div>
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Permissions">
        <SettingsCard>
          <SettingsLinkRow
            href="/settings/device-permissions"
            title="Camera, microphone, location and notifications"
            description="Check and allow device access"
          />
          <SettingsLinkRow href="/settings/linked-devices" title="Linked devices" description="Where you’re logged in" />
        </SettingsCard>
      </SettingsSection>
      <SettingsHint>
        {t("Zynon doesn’t use third-party advertising cookies. We store your login and preferences in this browser only.")}
      </SettingsHint>
    </SettingsPage>
  );
}
