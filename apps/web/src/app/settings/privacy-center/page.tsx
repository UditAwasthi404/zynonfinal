"use client";

import {
  SettingsCard,
  SettingsHint,
  SettingsLinkRow,
  SettingsPage,
  SettingsSection,
} from "@/components/settings/settings-page";
import { useT } from "@/lib/i18n";

export default function PrivacyCenterPage() {
  const t = useT();
  return (
    <SettingsPage
      title="Privacy Center"
      description="All your privacy controls in one place, and how Zynon handles your information."
    >
      <SettingsSection title="Who sees your content">
        <SettingsCard>
          <SettingsLinkRow href="/settings/account-privacy" title="Account privacy" description="Public or private account" />
          <SettingsLinkRow href="/settings/close-friends" title="Close Friends" description="People who see your close-friends story" />
          <SettingsLinkRow href="/settings/story" title="Story" description="Who can reply and see your activity" />
          <SettingsLinkRow href="/settings/like-and-share-counts" title="Like and share counts" description="Hide counts on your posts" />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Who can reach you">
        <SettingsCard>
          <SettingsLinkRow href="/settings/messages-and-story-replies" title="Messages and story replies" description="Who can message or reply to your story" />
          <SettingsLinkRow href="/settings/tags-and-mentions" title="Tags and mentions" description="Control tags and @mentions" />
          <SettingsLinkRow href="/settings/blocked" title="Blocked" description="Accounts you’ve blocked" />
          <SettingsLinkRow href="/settings/restricted" title="Restricted" description="Limit interactions without blocking" />
          <SettingsLinkRow href="/settings/hidden-words" title="Hidden Words" description="Filter offensive words from comments" />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Your information">
        <SettingsCard>
          <SettingsLinkRow href="/settings/your-activity" title="Your activity" description="Review likes, comments, and recent actions" />
          <SettingsLinkRow href="/settings/archiving-and-downloading" title="Download your information" description="Get a copy of what you’ve shared" />
          <SettingsLinkRow href="/settings/linked-devices" title="Linked devices" description="Where you’re logged in" />
          <SettingsLinkRow href="/settings/encrypted-backup" title="Encrypted backup" description="Back up your message keys" />
          <SettingsLinkRow href="/settings/website-permissions" title="Website permissions" description="Storage and permissions in this browser" />
        </SettingsCard>
      </SettingsSection>
      <SettingsHint>
        {t("Direct messages are end-to-end encrypted: only you and the people you talk to can read them. Zynon doesn’t sell your data or show third-party ads.")}
      </SettingsHint>
    </SettingsPage>
  );
}
