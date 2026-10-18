"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function SharingRemixesPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Sharing and remixes">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Sharing and remixes"
      description="Control whether others can share your posts or use them in remixes."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Allow post sharing"
          description="Others can share your posts to their stories or messages."
          control={
            <Toggle
              checked={settings.allowPostSharing}
              disabled={saving}
              label="Allow post sharing"
              onChange={(allowPostSharing) => void update({ allowPostSharing })}
            />
          }
        />
        <SettingsRowToggle
          title="Allow remixes"
          description="Others can remix your reels and posts."
          control={
            <Toggle
              checked={settings.allowRemixes}
              disabled={saving}
              label="Allow remixes"
              onChange={(allowRemixes) => void update({ allowRemixes })}
            />
          }
        />
      </SettingsCard>
      {error ? <p className="mt-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
    </SettingsPage>
  );
}
