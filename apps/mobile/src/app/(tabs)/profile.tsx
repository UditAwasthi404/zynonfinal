import { Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { View } from "react-native";
import { useAuth } from "@/providers/auth-provider";
import { ProfileScreen } from "@/components/profile/profile-screen";
import { colors } from "@/lib/theme";

export default function ProfileTab() {
  const insets = useSafeAreaInsets();
  const { user, loading } = useAuth();

  if (!loading && !user) return <Redirect href="/login" />;
  if (!user) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.bg }}>
      <ProfileScreen username={user.username} />
    </View>
  );
}
