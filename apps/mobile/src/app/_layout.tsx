import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";
import { colors } from "@/lib/theme";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryProvider>
        <AuthProvider>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
              animation: "fade",
            }}
          >
            <Stack.Screen name="(auth)" />
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="messages/index"
              options={{
                headerShown: true,
                title: "Messages",
                presentation: "card",
              }}
            />
            <Stack.Screen
              name="messages/[id]"
              options={{ headerShown: true, title: "Chat" }}
            />
            <Stack.Screen
              name="user/[username]"
              options={{ headerShown: true, title: "Profile" }}
            />
            <Stack.Screen
              name="settings/index"
              options={{ headerShown: true, title: "Settings" }}
            />
            <Stack.Screen
              name="create"
              options={{
                presentation: "modal",
                headerShown: true,
                title: "New post",
              }}
            />
            <Stack.Screen
              name="story/[userId]"
              options={{ presentation: "fullScreenModal", headerShown: false }}
            />
          </Stack>
        </AuthProvider>
      </QueryProvider>
    </GestureHandlerRootView>
  );
}
