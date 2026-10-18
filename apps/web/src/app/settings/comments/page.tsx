"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { AudienceSelect } from "@/components/settings/audience-select";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";

export default function CommentsSettingsPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Comments">
        <SettingsRowSkeleton />
      </SettingsPage>
    );
  }

  return (
    <SettingsPage
      title="Comments"
      description="Control who can comment on your posts and reels."
    >
      <SettingsCard>
        <SettingsRowToggle
          title="Allow comments from"
          description="Choose who is allowed to comment on your content."
          control={
            <AudienceSelect
              value={settings.allowCommentsFrom}
              disabled={saving}
              options={["EVERYONE", "FOLLOWERS", "FOLLOWING", "OFF"]}
              onChange={(allowCommentsFrom) => {
                void update({ allowCommentsFrom });
              }}
            />
          }
        />
      </SettingsCard>
      {error ? <p className="mt-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
    </SettingsPage>
  );
}
