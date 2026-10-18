import { useEffect, useState } from "react";
import { Redirect, Tabs, router } from "expo-router";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/providers/auth-provider";
import { api } from "@/lib/api";
import { Loading } from "@/components/ui";
import { colors } from "@/lib/theme";

function HeaderIcon({
  icon,
  label,
  badge,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  badge: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={badge > 0 ? `${label}, ${badge} unread` : label}
      style={styles.headerIcon}
    >
      <Ionicons name={icon} size={24} color={colors.text} />
      {badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function TabsLayout() {
  const { user, loading } = useAuth();
  const [notifBadge, setNotifBadge] = useState(0);
  const [msgBadge, setMsgBadge] = useState(0);

  useEffect(() => {
    if (!user) return;
    void api
      .notificationsUnreadCount()
      .then((r) => setNotifBadge(r.count))
      .catch(() => undefined);
    void api
      .messagesUnreadCount()
      .then((r) => setMsgBadge(r.count))
      .catch(() => undefined);
  }, [user]);

  if (loading) return <Loading />;
  if (!user) return <Redirect href="/(auth)/login" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        headerShadowVisible: false,
        headerStyle: {
          backgroundColor: colors.surface,
        },
        headerTitleStyle: {
          fontWeight: "700",
          fontSize: 17,
          color: colors.text,
        },
        headerTintColor: colors.text,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: Platform.OS === "ios" ? 88 : 64,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: "600",
          letterSpacing: 0.1,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          // Instagram: activity + DMs live in the Home header, not the tab bar.
          headerRight: () => (
            <View style={styles.headerActions}>
              <HeaderIcon
                icon="heart-outline"
                label="Activity"
                badge={notifBadge}
                onPress={() => {
                  setNotifBadge(0);
                  router.push("/notifications");
                }}
              />
              <HeaderIcon
                icon="paper-plane-outline"
                label="Messages"
                badge={msgBadge}
                onPress={() => router.push("/messages")}
              />
            </View>
          ),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? "search" : "search-outline"}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="new"
        options={{
          title: "Create",
          tabBarAccessibilityLabel: "Create",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="add-circle-outline" size={size + 2} color={color} />
          ),
        }}
        listeners={{
          tabPress: (e) => {
            // Opens the composer modal instead of switching tabs.
            e.preventDefault();
            router.push("/create");
          },
        }}
      />
      <Tabs.Screen
        name="reels"
        options={{
          title: "Reels",
          headerShown: false,
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? "play-circle" : "play-circle-outline"}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: "Activity",
          // Reached from the Home header heart; hidden from the tab bar.
          href: null,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? "person-circle" : "person-circle-outline"}
              size={size}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: "row", alignItems: "center", marginRight: 8 },
  headerIcon: { paddingHorizontal: 8 },
  badge: {
    position: "absolute",
    top: -4,
    right: 2,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
});
