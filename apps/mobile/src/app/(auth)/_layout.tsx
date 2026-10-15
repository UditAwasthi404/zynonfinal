import { Redirect, Stack } from "expo-router";
import { useAuth } from "@/providers/auth-provider";
import { Loading } from "@/components/ui";
import { colors } from "@/lib/theme";

export default function AuthLayout() {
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
