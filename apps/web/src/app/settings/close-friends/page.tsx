import { SettingsPage } from "@/components/settings/settings-page";
import { UserListManager } from "@/components/settings/user-list-manager";

export default function CloseFriendsPage() {
  return (
    <SettingsPage
      title="Close Friends"
      description="Share stories with a smaller group. Only people on this list can see Close Friends stories."
    >
      <UserListManager mode="close-friends" />
    </SettingsPage>
  );
}
