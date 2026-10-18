import { SettingsPage } from "@/components/settings/settings-page";
import { UserListManager } from "@/components/settings/user-list-manager";

export default function FavoritesPage() {
  return (
    <SettingsPage
      title="Favorites"
      description="Posts from people you add here appear first in your home feed, with a clear “Prioritized from Favorites” label."
    >
      <UserListManager mode="favorites" />
    </SettingsPage>
  );
}
