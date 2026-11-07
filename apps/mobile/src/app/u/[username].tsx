import { Redirect, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { View } from "react-native";
import { useAuth } from "@/providers/auth-provider";
import { ProfileScreen } from "@/components/profile/profile-screen";
import { colors } from "@/lib/theme";

export default function UserProfileRoute() {
  const insets = useSafeAreaInsets();
  const { user, loading } = useAuth();
  const { username } = useLocalSearchParams<{ username: string }>();
  const handle = String(username ?? "").replace(/^@/, "").toLowerCase();

  if (!loading && !user) return <Redirect href="/login" />;
  if (!handle) return <Redirect href="/(tabs)/profile" />;

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.bg }}>
      <ProfileScreen username={handle} />
    </View>
  );
}
