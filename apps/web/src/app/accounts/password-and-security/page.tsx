import { Panel } from "@/components/accounts/panel";
import { PasswordForm } from "@/components/accounts/password-form";
import { SettingsRow } from "@/components/accounts/settings-row";
import { TwoFactorPanel } from "@/components/accounts/two-factor-panel";

export default function PasswordSecurityPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-[family-name:var(--font-display)] text-3xl tracking-tight">
          Password and security
        </h1>
        <p className="mt-2 text-[15px] text-[var(--ig-muted)]">
          Protect your account and manage where you&apos;re logged in.
        </p>
      </div>

      <Panel
        title="Two-factor authentication"
        description="Require a code from your authenticator app after your password."
      >
        <TwoFactorPanel />
      </Panel>

      <Panel
        title="Change password"
        description="Changing your password signs out other devices for safety."
      >
        <PasswordForm />
      </Panel>

      <Panel title="Login activity">
        <SettingsRow
          href="/accounts/sessions"
          title="Where you're logged in"
          description="Review devices with access to your account"
        />
      </Panel>
    </div>
  );
}
