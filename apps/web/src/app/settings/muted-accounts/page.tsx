import { SettingsPage } from "@/components/settings/settings-page";
import { UserListManager } from "@/components/settings/user-list-manager";

export default function MutedAccountsPage() {
  return (
    <SettingsPage
      title="Muted accounts"
      description="Mute posts and stories from accounts without unfollowing them."
    >
      <UserListManager mode="muted" />
    </SettingsPage>
  );
}
