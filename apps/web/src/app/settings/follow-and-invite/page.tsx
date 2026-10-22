"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
  SettingsSection,
} from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { useSettings } from "@/hooks/use-settings";
import { SettingsRowSkeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/providers/auth-provider";
import { InviteStep } from "@/components/onboarding/invite-step";

export default function FollowInvitePage() {
  const { settings, loading, error, saving, update } = useSettings();
  const { user } = useAuth();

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
      {user ? (
        <SettingsSection title="Invite friends" description="Friends who join with your link count toward your Connector badge.">
          <SettingsCard>
            <div className="px-5 py-5 sm:px-6">
              <InviteStep username={user.username} />
            </div>
          </SettingsCard>
        </SettingsSection>
      ) : null}
      {error ? <p className="mt-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
    </SettingsPage>
  );
}
