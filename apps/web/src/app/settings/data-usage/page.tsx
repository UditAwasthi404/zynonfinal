"use client";

import { useEffect, useState } from "react";
import {
  SettingsCard,
  SettingsHint,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { PrefToggle } from "@/components/settings/pref-toggle";
import { useT } from "@/lib/i18n";

type NetInfo = { effectiveType?: string; saveData?: boolean; downlink?: number };

export default function DataUsagePage() {
  const t = useT();
  const [net, setNet] = useState<NetInfo | null>(null);

  useEffect(() => {
    const c = (navigator as Navigator & { connection?: NetInfo }).connection;
    if (!c) return;
    const id = window.setTimeout(() => setNet({ effectiveType: c.effectiveType, saveData: c.saveData, downlink: c.downlink }), 0);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <SettingsPage
      title="Data usage and media quality"
      description="Use less mobile data by loading lighter photos and videos on this device."
    >
      <SettingsSection title="Mobile data">
        <SettingsCard>
          <PrefToggle
            name="dataSaver"
            title="Data saver"
            description="Load smaller, lower-quality photos (up to 720px). Takes effect as new media loads."
          />
          <PrefToggle
            name="autoplay"
            title="Autoplay videos in feed"
            description="When off, feed videos wait for you to press play."
          />
        </SettingsCard>
      </SettingsSection>
      {net ? (
        <SettingsSection title="This connection">
          <SettingsCard>
            <div className="divide-y divide-[var(--z-border)] text-sm">
              {[
                [t("Network type"), (net.effectiveType ?? "—").toUpperCase()],
                [t("Estimated speed"), net.downlink != null ? `${net.downlink} Mbps` : "—"],
                [t("Browser data saver"), net.saveData ? t("On") : t("Off")],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between px-4 py-3 sm:px-5">
                  <span className="text-[var(--z-muted)]">{k}</span>
                  <span className="font-medium text-[var(--z-text)]">{v}</span>
                </div>
              ))}
            </div>
          </SettingsCard>
        </SettingsSection>
      ) : null}
      <SettingsHint>{t("These settings apply to this browser only.")}</SettingsHint>
    </SettingsPage>
  );
}
