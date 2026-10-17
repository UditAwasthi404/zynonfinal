"use client";

import Link from "next/link";
import {
  SettingsCard,
  SettingsLinkRow,
  SettingsSection,
} from "@/components/settings/settings-page";
import { SETTINGS_NAV } from "@/components/settings/settings-nav";
import { ThemeSwitcher } from "@/components/settings/theme-switcher";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";

export default function SettingsHubPage() {
  const { user } = useAuth();

  return (
    <div className="mx-auto max-w-xl space-y-7">
      <header className="border-b border-[var(--z-border)] pb-5">
        <h1 className="font-display text-2xl font-semibold tracking-[-0.03em]">
          Settings
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--z-muted)]">
          Manage privacy, notifications, appearance, and your account in one
          place. Each section explains what it controls.
        </p>
      </header>

      <SettingsSection
        title="Appearance"
        description="How Zynon looks on this device"
      >
        <SettingsCard>
          <div className="px-4 py-4 sm:px-5" id="appearance">
            <p className="text-[15px] font-semibold">Theme</p>
            <p className="mt-1 mb-3 text-sm leading-relaxed text-[var(--z-muted)]">
              Choose light or dark. Applies immediately on this browser.
            </p>
            <ThemeSwitcher />
          </div>
        </SettingsCard>
      </SettingsSection>

      {user ? (
        <SettingsSection
          title="Account"
          description="Password, security, and personal details"
        >
          <SettingsCard>
            <Link
              href="/accounts"
              className="group flex items-center gap-3 px-4 py-4 hover:bg-[var(--z-hover)] sm:px-5"
            >
              <Avatar
                src={user.avatarUrl}
                name={user.fullName || user.username}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold">Accounts Center</p>
                <p className="mt-0.5 text-sm text-[var(--z-muted)]">
                  @{user.username} · password, security, personal details
                </p>
              </div>
              <span
                className="text-[var(--z-muted)] transition-transform group-hover:translate-x-0.5"
                aria-hidden
              >
                ›
              </span>
            </Link>
          </SettingsCard>
        </SettingsSection>
      ) : null}

      <p className="rounded-[14px] border border-dashed border-[var(--z-border)] bg-[var(--z-surface-soft)] px-4 py-3 text-sm leading-relaxed text-[var(--z-muted)]">
        Browse by category below. On larger screens you can also jump from the
        sidebar.
      </p>

      {SETTINGS_NAV.map((group) => (
        <SettingsSection
          key={group.id}
          title={group.title}
          description={group.description}
        >
          <SettingsCard>
            {group.items.map((item) => (
              <SettingsLinkRow
                key={item.href}
                href={item.href}
                title={item.title}
                description={item.description}
              />
            ))}
          </SettingsCard>
        </SettingsSection>
      ))}
    </div>
  );
}
