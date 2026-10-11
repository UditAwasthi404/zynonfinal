import { Panel } from "@/components/accounts/panel";
import { SettingsRow } from "@/components/accounts/settings-row";

export default function AccountPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight">
          Account ownership and control
        </h1>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--ig-muted)]">
          Manage how your Zynon account is owned and controlled across your
          experience.
        </p>
      </div>

      <Panel>
        <SettingsRow
          href="/accounts/personal-details"
          title="Personal details"
          description="Review name, username and contact info"
        />
        <SettingsRow
          href="/accounts/password-and-security"
          title="Password and security"
          description="Login protection for this account"
        />
      </Panel>

      <Panel>
        <SettingsRow
          href="/accounts/account/deactivation-or-deletion"
          title="Deactivation or deletion"
          description="Deactivate or delete your Zynon account"
        />
      </Panel>
    </div>
  );
}
