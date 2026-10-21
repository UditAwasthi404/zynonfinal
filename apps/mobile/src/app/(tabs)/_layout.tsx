import { useEffect, useState } from "react";
import { Redirect, Tabs, router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/providers/auth-provider";
import { useTheme } from "@/providers/theme-provider";
import { api } from "@/lib/api";
import { Loading, LogoWordmark } from "@/components/ui";
import { FloatingTabBar } from "@/components/floating-tab-bar";
import { fonts } from "@/lib/theme";

function HeaderIcon({
  icon,
  label,
  badge,
  onPress,
  color,
  badgeBg,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  badge: number;
  onPress: () => void;
  color: string;
  badgeBg: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={badge > 0 ? `${label}, ${badge} unread` : label}
      style={styles.headerIcon}
    >
      <Ionicons name={icon} size={24} color={color} />
      {badge > 0 ? (
        <View style={[styles.badge, { backgroundColor: badgeBg }]}>
          <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export default function TabsLayout() {
  const { user, loading } = useAuth();
  const { colors } = useTheme();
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
      tabBar={(props) => <FloatingTabBar {...(props as any)} />}
      screenOptions={{
        headerShown: true,
        headerShadowVisible: false,
        headerStyle: {
          backgroundColor: colors.bg,
        },
        headerTitleStyle: {
          fontFamily: fonts.bodyBold,
          fontWeight: "700",
          fontSize: 17,
          color: colors.text,
        },
        headerTintColor: colors.text,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          headerTitle: () => <LogoWordmark />,
          headerRight: () => (
            <View style={styles.headerActions}>
              <HeaderIcon
                icon="heart-outline"
                label="Activity"
                badge={notifBadge}
                color={colors.text}
                badgeBg={colors.like}
                onPress={() => {
                  setNotifBadge(0);
                  router.push("/notifications");
                }}
              />
              <HeaderIcon
                icon="paper-plane-outline"
                label="Messages"
                badge={msgBadge}
                color={colors.text}
                badgeBg={colors.like}
                onPress={() => router.push("/messages")}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
        }}
      />
      <Tabs.Screen
        name="new"
        options={{
          title: "Create",
          tabBarAccessibilityLabel: "Create",
        }}
        listeners={{
          tabPress: (e) => {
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
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: "Activity",
          href: null,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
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
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
});
