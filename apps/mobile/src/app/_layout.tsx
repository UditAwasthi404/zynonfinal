import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  useFonts,
  SpaceGrotesk_400Regular,
  SpaceGrotesk_500Medium,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from "@expo-google-fonts/space-grotesk";
import {
  SpaceMono_400Regular,
  SpaceMono_700Bold,
} from "@expo-google-fonts/space-mono";
import { AuthProvider } from "@/providers/auth-provider";
import { QueryProvider } from "@/providers/query-provider";
import { ThemeProvider, useTheme } from "@/providers/theme-provider";
import { attachDeepLinkHandlers } from "@/lib/deep-links";
import { fonts } from "@/lib/theme";
import { ToastHost } from "@/components/toast-host";
import { Loading } from "@/components/ui";

function RootNavigator() {
  const { colors, resolved } = useTheme();

  return (
    <>
      <StatusBar style={resolved === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: "fade",
          headerStyle: { backgroundColor: colors.bg },
          headerTitleStyle: {
            fontFamily: fonts.bodyBold,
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
          name="snap/index"
          options={{ presentation: "fullScreenModal", headerShown: false }}
        />
        <Stack.Screen
          name="instant/index"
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
    </>
  );
}

export default function RootLayout() {
  useEffect(() => attachDeepLinkHandlers(), []);

  const [fontsLoaded] = useFonts({
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    SpaceMono_400Regular,
    SpaceMono_700Bold,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        {fontsLoaded ? (
          <QueryProvider>
            <AuthProvider>
              <RootNavigator />
            </AuthProvider>
          </QueryProvider>
        ) : (
          <Loading />
        )}
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
