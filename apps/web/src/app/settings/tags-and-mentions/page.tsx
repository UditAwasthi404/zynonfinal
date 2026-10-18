"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { AudienceSelect } from "@/components/settings/audience-select";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function TagsMentionsPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Tags and mentions">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Tags and mentions"
      description="Control who can tag you in posts and mention you in captions, comments, and stories."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Allow tags from"
          control={
            <AudienceSelect
              value={settings.allowTagsFrom}
              disabled={saving}
              options={["EVERYONE", "FOLLOWING", "OFF"]}
              onChange={(allowTagsFrom) => void update({ allowTagsFrom })}
            />
          }
        />
        <SettingsRowToggle
          title="Allow mentions from"
          control={
            <AudienceSelect
              value={settings.allowMentionsFrom}
              disabled={saving}
              options={["EVERYONE", "FOLLOWING", "OFF"]}
              onChange={(allowMentionsFrom) =>
                void update({ allowMentionsFrom })
              }
            />
          }
        />
      </SettingsCard>
      {error ? <p className="mt-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
    </SettingsPage>
  );
}
