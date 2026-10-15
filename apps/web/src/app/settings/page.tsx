"use client";

import Link from "next/link";
import {
  SettingsCard,
  SettingsLinkRow,
} from "@/components/settings/settings-page";
import { ThemeSwitcher } from "@/components/settings/theme-switcher";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";

/** Mobile-only full index (desktop uses the settings sidebar). */
function MobileSettingsIndex() {
  return (
    <div className="space-y-5 lg:hidden">
      <div>
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
          How you use Zynon
        </p>
        <SettingsCard>
          <SettingsLinkRow href="/settings/saved" title="Saved" />
          <SettingsLinkRow href="/settings/archive" title="Archive" />
          <SettingsLinkRow href="/settings/your-activity" title="Your activity" />
          <SettingsLinkRow href="/settings/notifications" title="Notifications" />
          <SettingsLinkRow
            href="/settings/time-management"
            title="Time management"
          />
        </SettingsCard>
      </div>

      <div>
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
          Who can see your content
        </p>
        <SettingsCard>
          <SettingsLinkRow
            href="/settings/account-privacy"
            title="Account privacy"
          />
          <SettingsLinkRow href="/settings/close-friends" title="Close Friends" />
          <SettingsLinkRow href="/settings/blocked" title="Blocked" />
          <SettingsLinkRow href="/settings/story" title="Story" />
          <SettingsLinkRow href="/settings/comments" title="Comments" />
          <SettingsLinkRow
            href="/settings/sharing-and-remixes"
            title="Sharing and remixes"
          />
        </SettingsCard>
      </div>

      <div>
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
          How others can interact with you
        </p>
        <SettingsCard>
          <SettingsLinkRow
            href="/settings/messages-and-story-replies"
            title="Messages and story replies"
          />
          <SettingsLinkRow
            href="/settings/tags-and-mentions"
            title="Tags and mentions"
          />
          <SettingsLinkRow href="/settings/restricted" title="Restricted" />
          <SettingsLinkRow
            href="/settings/limit-interactions"
            title="Limit interactions"
          />
          <SettingsLinkRow href="/settings/hidden-words" title="Hidden Words" />
          <SettingsLinkRow
            href="/settings/follow-and-invite"
            title="Follow and invite friends"
          />
          <SettingsLinkRow
            href="/settings/follow-requests"
            title="Follow requests"
          />
        </SettingsCard>
      </div>

      <div>
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
          What you see
        </p>
        <SettingsCard>
          <SettingsLinkRow href="/settings/favorites" title="Favorites" />
          <SettingsLinkRow
            href="/settings/muted-accounts"
            title="Muted accounts"
          />
          <SettingsLinkRow
            href="/settings/content-preferences"
            title="Content preferences"
          />
          <SettingsLinkRow
            href="/settings/like-and-share-counts"
            title="Like and share counts"
          />
        </SettingsCard>
      </div>

      <div>
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
          Your app and media
        </p>
        <SettingsCard>
          <SettingsLinkRow
            href="/settings/device-permissions"
            title="Device permissions"
          />
          <SettingsLinkRow
            href="/settings/archiving-and-downloading"
            title="Archiving and downloading"
          />
          <SettingsLinkRow href="/settings/accessibility" title="Accessibility" />
          <SettingsLinkRow href="/settings/language" title="Language" />
          <SettingsLinkRow
            href="/settings/data-usage"
            title="Data usage and media quality"
          />
          <SettingsLinkRow
            href="/settings/website-permissions"
            title="Website permissions"
          />
        </SettingsCard>
      </div>

      <div>
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
          More info and support
        </p>
        <SettingsCard>
          <SettingsLinkRow href="/settings/help" title="Help" />
          <SettingsLinkRow
            href="/settings/privacy-center"
            title="Privacy Center"
          />
          <SettingsLinkRow
            href="/settings/account-status"
            title="Account Status"
          />
          <SettingsLinkRow href="/settings/about" title="About" />
        </SettingsCard>
      </div>
    </div>
  );
}

export default function SettingsHubPage() {
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header>
        <h1 className="z-page-title">Settings</h1>
        <p className="z-page-sub">Privacy, appearance, and account</p>
      </header>

      <div id="appearance">
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
          Appearance
        </p>
        <SettingsCard>
          <div className="px-4 py-4">
            <p className="text-[15px] font-medium">Theme</p>
            <p className="mt-1 mb-3 text-sm text-[var(--z-muted)]">
              Light or dark appearance.
            </p>
            <ThemeSwitcher />
          </div>
        </SettingsCard>
      </div>

      {user ? (
        <div>
          <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--z-muted)]">
            Account
          </p>
          <SettingsCard>
            <Link
              href="/accounts"
              className="flex items-center gap-3 px-4 py-4 hover:bg-[var(--z-hover)]"
            >
              <Avatar
                src={user.avatarUrl}
                name={user.fullName || user.username}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Accounts Center</p>
                <p className="text-sm text-[var(--z-muted)]">
                  Password, security, and personal details
                </p>
              </div>
              <span className="text-[var(--z-muted)]">›</span>
            </Link>
          </SettingsCard>
        </div>
      ) : null}

      <p className="hidden text-sm text-[var(--z-muted)] lg:block">
        Pick a section from the sidebar to manage privacy, notifications, and
        more.
      </p>

      <MobileSettingsIndex />
    </div>
  );
}
