import { SettingsPage } from "@/components/settings/settings-page";
import { UserListManager } from "@/components/settings/user-list-manager";

export default function BlockedPage() {
  return (
    <SettingsPage
      title="Blocked"
      description="People you block can't see your profile or content, and you won't see theirs."
    >
      <UserListManager mode="blocked" />
    </SettingsPage>
  );
}
