import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  Easing,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { haptics } from "@/lib/haptics";

/**
 * Instagram-style bottom sheet: dimmed backdrop, grab handle, slides up,
 * drag down (or tap outside) to dismiss.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const y = useRef(new Animated.Value(1)).current; // 0 = open, 1 = closed
  const drag = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setMounted(true);
      drag.setValue(0);
      Animated.timing(y, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    } else if (mounted) {
      Animated.timing(y, {
        toValue: 1,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => finished && setMounted(false));
    }
  }, [visible, mounted, y, drag]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
      onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy > 90 || g.vy > 1) onClose();
        else Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;

  if (!mounted) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.backdrop,
          { opacity: y.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View
        style={[
          styles.sheet,
          { paddingBottom: insets.bottom + 8 },
          {
            transform: [
              { translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, 600] }) },
              { translateY: drag },
            ],
          },
        ]}
        accessibilityViewIsModal
      >
        <View {...pan.panHandlers} style={styles.handleZone}>
          <View style={styles.handle} />
          {title ? <Text style={styles.title}>{title}</Text> : null}
        </View>
        {children}
      </Animated.View>
    </Modal>
  );
}

export type SheetAction = {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  destructive?: boolean;
  onPress: () => void;
};

/** A BottomSheet with a list of tappable actions (replaces Alert menus). */
export function ActionSheet({
  visible,
  onClose,
  title,
  actions,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  actions: SheetAction[];
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title}>
      {actions.map((a) => (
        <Pressable
          key={a.label}
          onPress={() => {
            haptics.select();
            onClose();
            // Let the sheet start closing before opening anything else.
            setTimeout(a.onPress, 200);
          }}
          style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
          accessibilityRole="button"
        >
          {a.icon ? (
            <Ionicons name={a.icon} size={22} color={a.destructive ? colors.danger : colors.text} />
          ) : null}
          <Text style={[styles.actionText, a.destructive && styles.danger]}>{a.label}</Text>
        </Pressable>
      ))}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    backdrop: { backgroundColor: colors.overlay },
    sheet: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: colors.surface,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      borderTopWidth: 1,
      borderColor: colors.border,
      maxHeight: "85%",
      overflow: "hidden",
    },
    handleZone: { alignItems: "center", paddingTop: 10, paddingBottom: 6 },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.surfaceHigh,
    },
    title: {
      marginTop: 10,
      fontWeight: "700",
      fontSize: 15,
      color: colors.text,
      letterSpacing: -0.2,
    },
    action: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingHorizontal: 20,
      paddingVertical: 14,
    },
    actionPressed: { backgroundColor: colors.hover },
    actionText: { fontSize: 16, color: colors.text },
    danger: { color: colors.danger, fontWeight: "600" },
  }),
);
