"use client";

import { useT } from "@/lib/i18n";
import { SettingsCard, SettingsPage } from "./settings-page";

export function ComingSoonPage({
  title,
  description,
  points,
}: {
  title: string;
  description: string;
  points?: string[];
}) {
  const t = useT();
  return (
    <SettingsPage title={title} description={description}>
      <SettingsCard>
        <div className="px-4 py-6">
          <p className="text-sm font-semibold">{t("Available in this section")}</p>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[var(--z-muted)]">
            {(
              points ?? [
                "Preferences are stored with your account where controls are live.",
                "Additional Instagram-parity tools will unlock as features ship (stories, DMs, reels).",
              ]
            ).map((p) => (
              <li key={p}>{t(p)}</li>
            ))}
          </ul>
        </div>
      </SettingsCard>
    </SettingsPage>
  );
}
