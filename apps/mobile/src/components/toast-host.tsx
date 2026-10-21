import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { subscribeToast, toast, type ToastItem } from "@/lib/toast";
import { fonts, nav } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";

const ICON = {
  success: "checkmark-circle",
  error: "alert-circle",
  info: "information-circle",
} as const;

/** Renders the global toast above the tab bar. Mount once at the root. */
export function ToastHost() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState<ToastItem | null>(null);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(
    () =>
      subscribeToast((t) => {
        if (t) {
          setItem(t);
          Animated.spring(anim, {
            toValue: 1,
            friction: 7,
            useNativeDriver: true,
          }).start();
        } else {
          Animated.timing(anim, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
          }).start(({ finished }) => {
            if (finished) setItem(null);
          });
        }
      }),
    [anim],
  );

  if (!item) return null;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          bottom: insets.bottom + nav.height + nav.bottom + 12,
          opacity: anim,
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [24, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable
        onPress={toast.dismiss}
        style={styles.toast}
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
      >
        <Ionicons
          name={ICON[item.kind]}
          size={18}
          color={
            item.kind === "error"
              ? colors.danger
              : item.kind === "success"
                ? colors.success
                : colors.accent
          }
        />
        <Text style={styles.text} numberOfLines={2}>
          {item.message}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    wrap: { position: "absolute", left: 16, right: 16, alignItems: "center" },
    toast: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      maxWidth: 420,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    text: {
      color: colors.text,
      fontFamily: fonts.bodySemi,
      fontSize: 13,
      fontWeight: "600",
      flexShrink: 1,
    },
  }),
);
