"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { AudienceSelect } from "@/components/settings/audience-select";
import { Toggle } from "@/components/settings/toggle";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function StorySettingsPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Story">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Story"
      description="Control replies and whether your activity status is shown while viewing stories."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Allow story replies from"
          control={
            <AudienceSelect
              value={settings.allowStoryRepliesFrom}
              disabled={saving}
              options={["EVERYONE", "FOLLOWERS", "FOLLOWING", "OFF"]}
              onChange={(allowStoryRepliesFrom) =>
                void update({ allowStoryRepliesFrom })
              }
            />
          }
        />
        <SettingsRowToggle
          title="Show activity status"
          description="Allow accounts you follow and anyone you message to see when you were last active."
          control={
            <Toggle
              checked={settings.showActivityStatus}
              disabled={saving}
              label="Show activity status"
              onChange={(showActivityStatus) =>
                void update({ showActivityStatus })
              }
            />
          }
        />
      </SettingsCard>
      {error ? <p className="mt-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
    </SettingsPage>
  );
}
