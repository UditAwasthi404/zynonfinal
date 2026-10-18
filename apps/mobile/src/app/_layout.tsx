import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";
import { attachDeepLinkHandlers } from "@/lib/deep-links";
import { colors } from "@/lib/theme";
import { ToastHost } from "@/components/toast-host";

export default function RootLayout() {
  useEffect(() => attachDeepLinkHandlers(), []);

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
              headerStyle: { backgroundColor: colors.surface },
              headerTitleStyle: {
                fontWeight: "700",
                color: colors.text,
              },
              headerTintColor: colors.text,
              headerShadowVisible: false,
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
            <Stack.Screen
              name="tag/[name]"
              options={{ headerShown: true, title: "Tag" }}
            />
            <Stack.Screen
              name="place/[name]"
              options={{ headerShown: true, title: "Place" }}
            />
            <Stack.Screen
              name="live/index"
              options={{ headerShown: true, title: "Live" }}
            />
            <Stack.Screen
              name="live/[id]"
              options={{ headerShown: true, title: "Live" }}
            />
            <Stack.Screen
              name="saved/index"
              options={{ headerShown: true, title: "Saved" }}
            />
            <Stack.Screen
              name="highlight/[id]"
              options={{ headerShown: true, title: "Highlight" }}
            />
            <Stack.Screen
              name="insights/index"
              options={{ headerShown: true, title: "Insights" }}
            />
            <Stack.Screen
              name="channels/index"
              options={{ headerShown: true, title: "Channels" }}
            />
            <Stack.Screen
              name="map/index"
              options={{ headerShown: true, title: "Map" }}
            />
            <Stack.Screen
              name="shop/index"
              options={{ headerShown: true, title: "Shop" }}
            />
            <Stack.Screen
              name="qr/index"
              options={{ headerShown: true, title: "QR code" }}
            />
            <Stack.Screen
              name="algorithm/index"
              options={{ headerShown: true, title: "Your algorithm" }}
            />
            <Stack.Screen
              name="editor/index"
              options={{ headerShown: true, title: "Editor" }}
            />
            <Stack.Screen
              name="verified/index"
              options={{ headerShown: true, title: "Verified" }}
            />
          </Stack>
          <ToastHost />
        </AuthProvider>
      </QueryProvider>
    </GestureHandlerRootView>
  );
}
