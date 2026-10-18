"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function LimitInteractionsPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Limit interactions">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Limit interactions"
      description="Temporarily limit who can comment, mention you, or tag you — similar to Instagram’s Limit interactions."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Limit interactions"
          description="When on, only people you follow can comment, tag, or mention you."
          control={
            <Toggle
              checked={settings.limitInteractions}
              disabled={saving}
              label="Limit interactions"
              onChange={(limitInteractions) =>
                void update({ limitInteractions })
              }
            />
          }
        />
      </SettingsCard>
      {error ? <p className="mt-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
    </SettingsPage>
  );
}
