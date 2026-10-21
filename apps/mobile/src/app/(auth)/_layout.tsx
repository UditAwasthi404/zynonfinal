import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/providers/auth-provider";
import { Loading } from "@/components/ui";
import { useTheme } from "@/providers/theme-provider";

export default function AuthLayout() {
  const { colors } = useTheme();
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (user) return <Redirect href="/(tabs)" />;
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    />
  );
}
