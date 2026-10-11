"use client";

import { Panel } from "@/components/accounts/panel";
import { SettingsRow } from "@/components/accounts/settings-row";
import { useAuth } from "@/providers/auth-provider";

export default function AccountsHubPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight text-[var(--ig-text)]">
          Accounts Center
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[var(--ig-muted)]">
          Manage your Zynon account info, login security, and devices — similar
          to Instagram&apos;s Accounts Center.
        </p>
      </div>

      <Panel>
        <div className="flex items-center gap-4 px-5 py-5">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[linear-gradient(135deg,#f58529,#dd2a7b,#8134af)] text-lg font-bold text-white">
            {(user?.fullName || user?.username || "?").slice(0, 1).toUpperCase()}
          </div>
          <div>
            <p className="text-base font-semibold text-[var(--ig-text)]">
              {user?.fullName || user?.username}
            </p>
            <p className="text-sm text-[var(--ig-muted)]">@{user?.username}</p>
            <p className="text-sm text-[var(--ig-muted)]">{user?.email}</p>
          </div>
        </div>
      </Panel>

      <Panel
        title="Account settings"
        description="Update the details people see on your profile and how you sign in."
      >
        <SettingsRow
          href="/accounts/personal-details"
          title="Personal details"
          description="Name, username, and bio"
        />
        <SettingsRow
          href="/accounts/password-and-security"
          title="Password and security"
          description="Change password and review login protection"
        />
        <SettingsRow
          href="/accounts/sessions"
          title="Where you're logged in"
          description="See active devices and log out remotely"
        />
      </Panel>

      <Panel>
        <SettingsRow
          href="/accounts/account"
          title="Account ownership and control"
          description="Learn about account options and ownership tools"
        />
      </Panel>
    </div>
  );
}
