import { Platform, Pressable, StyleSheet, View } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { grad, nav, radius } from "@/lib/theme";
import { useTheme , makeStyles } from "@/providers/theme-provider";
import { Avatar } from "./ui";
import { useAuth } from "@/providers/auth-provider";

const TAB_META: Record<
  string,
  { icon: keyof typeof Ionicons.glyphMap; iconFilled: keyof typeof Ionicons.glyphMap }
> = {
  index: { icon: "home-outline", iconFilled: "home" },
  search: { icon: "search-outline", iconFilled: "search" },
  new: { icon: "add", iconFilled: "add" },
  reels: { icon: "play-circle-outline", iconFilled: "play-circle" },
  profile: { icon: "person-outline", iconFilled: "person" },
};

type TabRoute = { key: string; name: string; params?: object };

/** Web `.z-mobile-nav` — floating frosted bar with crimson create pill. */
export function FloatingTabBar({ state, descriptors, navigation }: any) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { resolved } = useTheme();
  const { user } = useAuth();
  const bottom = Math.max(insets.bottom, nav.bottom);

  const visibleRoutes = (state.routes as TabRoute[]).filter((route) => {
    const opts = descriptors[route.key]?.options as { href?: null | string } | undefined;
    if (opts?.href === null) return false;
    return route.name !== "notifications";
  });

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { paddingBottom: bottom, paddingHorizontal: nav.inset }]}
    >
      <View style={styles.bar}>
        <BlurView
          intensity={Platform.OS === "ios" ? 48 : 80}
          tint={resolved === "dark" ? "dark" : "light"}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor:
                resolved === "dark"
                  ? "rgba(18, 18, 22, 0.72)"
                  : "rgba(255, 255, 255, 0.82)",
            },
          ]}
        />

        {visibleRoutes.map((route) => {
          const index = (state.routes as TabRoute[]).findIndex(
            (r) => r.key === route.key,
          );
          const focused = state.index === index;
          const meta = TAB_META[route.name] ?? {
            icon: "ellipse-outline" as const,
            iconFilled: "ellipse" as const,
          };
          const isCreate = route.name === "new";
          const isProfile = route.name === "profile";

          const onPress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (isCreate) return;
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name, route.params);
            }
          };

          if (isCreate) {
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                accessibilityRole="button"
                accessibilityLabel="Create"
                style={({ pressed }) => [
                  styles.createHit,
                  pressed && { transform: [{ scale: 0.94 }] },
                ]}
              >
                <LinearGradient
                  colors={[...grad.create]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.createPill}
                >
                  <Ionicons name="add" size={26} color="#fff" />
                </LinearGradient>
              </Pressable>
            );
          }

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() =>
                navigation.emit({ type: "tabLongPress", target: route.key })
              }
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              style={styles.item}
            >
              {focused ? <View style={styles.activeGlow} /> : null}
              {isProfile ? (
                <View style={[styles.avatarRing, focused && styles.avatarRingActive]}>
                  <Avatar
                    uri={user?.avatarUrl}
                    name={user?.fullName || user?.username || "You"}
                    size={26}
                  />
                </View>
              ) : (
                <Ionicons
                  name={focused ? meta.iconFilled : meta.icon}
                  size={24}
                  color={focused ? colors.text : colors.muted}
                />
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    wrap: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 40,
    },
    bar: {
      height: nav.height,
      borderRadius: nav.radius,
      overflow: "hidden",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-around",
      paddingHorizontal: 6,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    item: {
      flex: 1,
      height: "100%",
      alignItems: "center",
      justifyContent: "center",
    },
    activeGlow: {
      position: "absolute",
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.accentTint,
    },
    createHit: {
      width: 52,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
    },
    createPill: {
      width: 48,
      height: 36,
      borderRadius: radius.sm,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.18)",
    },
    avatarRing: {
      padding: 1.5,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: "transparent",
    },
    avatarRingActive: {
      borderColor: colors.accent,
    },
  }),
);
