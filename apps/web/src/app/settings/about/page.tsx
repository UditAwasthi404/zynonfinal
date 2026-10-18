"use client";

import {
  SettingsCard,
  SettingsLinkRow,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { useT } from "@/lib/i18n";

const BUILD = (process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 7) || "dev";
const ENV = process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV ?? "";

export default function AboutPage() {
  const t = useT();
  return (
    <SettingsPage title="About" description="About Zynon and this version of the app.">
      <SettingsCard>
        <div className="flex items-center gap-4 px-4 py-5 sm:px-5">
          <span className="font-display text-3xl font-semibold tracking-[-0.04em] text-[var(--z-text)]">Zynon</span>
          <span className="text-sm text-[var(--z-muted)]">{t("Posts, people, and messages.")}</span>
        </div>
        <div className="divide-y divide-[var(--z-border)] border-t border-[var(--z-border)] text-sm">
          {[
            [t("Version"), `web · ${BUILD}`],
            [t("Environment"), ENV],
            [t("Made in"), "India 🇮🇳"],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between px-4 py-3 sm:px-5">
              <span className="text-[var(--z-muted)]">{k}</span>
              <span className="font-mono text-[13px] text-[var(--z-text)]" data-testid={k === t("Version") ? "about-version" : undefined}>{v}</span>
            </div>
          ))}
        </div>
      </SettingsCard>
      <SettingsSection title="What’s inside">
        <SettingsCard>
          <p className="px-4 py-4 text-sm leading-relaxed text-[var(--z-muted)] sm:px-5">
            {t("Feed, reels, stories, end-to-end encrypted messages, calls, communities, channels, notes and the Friend Map — with no third-party ads.")}
          </p>
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="More">
        <SettingsCard>
          <SettingsLinkRow href="/settings/privacy-center" title="Privacy Center" description="How your information is handled" />
          <SettingsLinkRow href="/settings/help" title="Help" description="Answers to common questions" />
          <SettingsLinkRow href="/settings/account-status" title="Account Status" description="Your account’s standing" />
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  );
}
