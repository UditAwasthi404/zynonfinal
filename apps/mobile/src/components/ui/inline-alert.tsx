import { Pressable, Text, View, StyleSheet } from "react-native";
import { colors } from "@/lib/theme";

export function InlineAlert({
  tone,
  title,
  children,
  onDismiss,
}: {
  tone: "error" | "info";
  title?: string;
  children: string;
  onDismiss?: () => void;
}) {
  const isError = tone === "error";
  return (
    <View
      style={[
        styles.box,
        isError ? styles.errorBox : styles.infoBox,
      ]}
    >
      <View style={{ flex: 1, gap: 4 }}>
        {title ? (
          <Text style={[styles.title, isError ? styles.errorText : styles.infoText]}>
            {title}
          </Text>
        ) : null}
        <Text style={[styles.body, isError ? styles.errorText : styles.infoText]}>
          {children}
        </Text>
      </View>
      {onDismiss ? (
        <Pressable onPress={onDismiss} hitSlop={8}>
          <Text style={styles.dismiss}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
  },
  errorBox: {
    backgroundColor: "rgba(206,44,49,0.08)",
    borderColor: "rgba(206,44,49,0.25)",
  },
  infoBox: {
    backgroundColor: "rgba(91,91,214,0.08)",
    borderColor: "rgba(91,91,214,0.22)",
  },
  title: { fontSize: 14, fontWeight: "700" },
  body: { fontSize: 13, lineHeight: 18 },
  errorText: { color: colors.danger },
  infoText: { color: colors.accentText },
  dismiss: { color: colors.muted, fontSize: 14, fontWeight: "700" },
});
