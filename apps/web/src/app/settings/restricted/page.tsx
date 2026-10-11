import { SettingsPage } from "@/components/settings/settings-page";
import { UserListManager } from "@/components/settings/user-list-manager";

export default function RestrictedPage() {
  return (
    <SettingsPage
      title="Restricted"
      description="Comments from restricted accounts are only visible to them unless you approve them. They won't see when you're online or when you've read their messages."
    >
      <UserListManager mode="restricted" />
    </SettingsPage>
  );
}
