"use client";

import Link from "next/link";
import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { AudienceSelect } from "@/components/settings/audience-select";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function MessagesStoryRepliesPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Messages and story replies">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Messages and story replies"
      description="Choose who can message you and reply to your stories."
    >
      <p className="mb-4 text-sm">
        <Link
          href="/messages"
          className="font-semibold text-[var(--z-accent-text)] hover:opacity-80"
        >
          Open Messages inbox →
        </Link>
      </p>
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
      {error ? <p className="mt-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
    </SettingsPage>
  );
}
