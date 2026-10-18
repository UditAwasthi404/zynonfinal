"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function FollowInvitePage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Follow and invite friends">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Follow and invite friends"
      description="Control whether Zynon can suggest your account to others."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Similar account suggestions"
          description="Include your account when recommending similar accounts to others."
          control={
            <Toggle
              checked={settings.similarAccountSuggestions}
              disabled={saving}
              label="Similar account suggestions"
              onChange={(similarAccountSuggestions) =>
                void update({ similarAccountSuggestions })
              }
            />
          }
        />
        <SettingsRowToggle
          title="Show activity status"
          description="Let people see when you were last active on Zynon."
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
