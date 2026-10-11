"use client";

import {
  SettingsCard,
  SettingsPage,
  SettingsRowToggle,
} from "@/components/settings/settings-page";
import { Toggle } from "@/components/settings/toggle";
import { useSettings } from "@/hooks/use-settings";

const KEYS: { key: string; title: string; description: string }[] = [
  {
    key: "posts",
    title: "Posts, stories and comments",
    description: "Likes, comments, and other feedback on your content",
  },
  {
    key: "following",
    title: "Following and followers",
    description: "New followers and accepted follow requests",
  },
  {
    key: "messages",
    title: "Messages",
    description: "Message requests and other chat activity",
  },
  {
    key: "live",
    title: "Live and reels",
    description: "When people you follow go live or share reels",
  },
  {
    key: "fromZynon",
    title: "From Zynon",
    description: "Reminders, product updates, and tips",
  },
];

export default function NotificationsSettingsPage() {
  const { settings, loading, error, saving, update } = useSettings();

  if (loading || !settings) {
    return (
      <SettingsPage title="Notifications">
        <p className="text-sm text-[var(--ig-muted)]">Loading…</p>
      </SettingsPage>
    );
  }

  const notifications = settings.notifications ?? {};

  return (
    <SettingsPage
      title="Notifications"
      description="Choose what you're notified about."
    >
      <SettingsCard>
        {KEYS.map((item) => {
          const checked = notifications[item.key] !== false;
          return (
            <SettingsRowToggle
              key={item.key}
              title={item.title}
              description={item.description}
              control={
                <Toggle
                  checked={checked}
                  disabled={saving}
                  label={item.title}
                  onChange={(next) => {
                    void update({
                      notifications: { ...notifications, [item.key]: next },
                    });
                  }}
                />
              }
            />
          );
        })}
      </SettingsCard>
      {error ? <p className="mt-3 text-sm text-[#ed4956]">{error}</p> : null}
    </SettingsPage>
  );
}
