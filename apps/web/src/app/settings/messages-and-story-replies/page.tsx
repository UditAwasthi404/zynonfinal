"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { AudienceSelect } from "@/components/settings/audience-select";
import { useSettings } from "@/hooks/use-settings";

export default function MessagesStoryRepliesPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Messages and story replies">
        <p className="text-sm text-[var(--ig-muted)]">Loading…</p>
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Messages and story replies"
      description="Choose who can message you and reply to your stories."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Message requests"
          description="Who can send you message requests."
          control={
            <AudienceSelect
              value={settings.allowMessageRequestsFrom}
              disabled={saving}
              options={["EVERYONE", "FOLLOWING", "OFF"]}
              onChange={(allowMessageRequestsFrom) =>
                void update({ allowMessageRequestsFrom })
              }
            />
          }
        />
        <SettingsRowToggle
          title="Story replies"
          description="Who can reply to your stories."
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
      </SettingsCard>
      {error ? <p className="mt-3 text-sm text-[#ed4956]">{error}</p> : null}
    </SettingsPage>
  );
}
