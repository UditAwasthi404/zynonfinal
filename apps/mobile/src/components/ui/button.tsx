import {
  ActivityIndicator,
  Pressable,
  Text,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors } from "@/lib/theme";

export function Button({
  children,
  pending,
  style,
  disabled,
  ...props
}: Omit<PressableProps, "style" | "children"> & {
  children: string;
  pending?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const isDisabled = Boolean(disabled || pending);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.btn,
        pressed && !isDisabled ? styles.pressed : null,
        isDisabled ? styles.disabled : null,
        style,
      ]}
      {...props}
    >
      {pending ? (
        <ActivityIndicator color={colors.bg} />
      ) : (
        <Text style={styles.label}>{children}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  pressed: { opacity: 0.88 },
  disabled: { opacity: 0.55 },
  label: {
    color: colors.bg,
    fontSize: 15,
    fontWeight: "700",
  },
});
