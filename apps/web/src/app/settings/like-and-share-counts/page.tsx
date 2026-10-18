"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function LikeShareCountsPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Like and share counts">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Like and share counts"
      description="Hide like and view counts on posts and reels you share. Counts are still visible to you."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Hide like and view counts"
          control={
            <Toggle
              checked={settings.hideLikeAndViewCounts}
              disabled={saving}
              label="Hide like and view counts"
              onChange={(hideLikeAndViewCounts) =>
                void update({ hideLikeAndViewCounts })
              }
            />
          }
        />
      </SettingsCard>
      {error ? <p className="mt-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
    </SettingsPage>
  );
}
