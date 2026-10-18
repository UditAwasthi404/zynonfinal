import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

/** "♪ Title · Artist" chip + mute toggle overlaid on media (Instagram style). */
export function MusicChip({
  title,
  soundOn,
  playing,
  onToggleSound,
  position = "bottom",
}: {
  title: string;
  soundOn: boolean;
  playing: boolean;
  onToggleSound: () => void;
  position?: "bottom" | "top";
}) {
  return (
    <View
      pointerEvents="box-none"
      style={[styles.row, position === "top" ? styles.top : styles.bottom]}
    >
      <Pressable
        onPress={onToggleSound}
        style={styles.chip}
        accessibilityLabel={`Song: ${title}`}
      >
        <Ionicons
          name={playing ? "musical-notes" : "musical-note"}
          size={13}
          color="#fff"
        />
        <Text style={styles.chipText} numberOfLines={1}>
          {title}
          {!soundOn ? " · Tap for sound" : ""}
        </Text>
      </Pressable>
      <Pressable
        onPress={onToggleSound}
        hitSlop={8}
        style={styles.mute}
        accessibilityRole="button"
        accessibilityLabel={soundOn ? "Mute" : "Turn sound on"}
      >
        <Ionicons
          name={soundOn ? "volume-high" : "volume-mute"}
          size={15}
          color="#fff"
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: "absolute",
    left: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  bottom: { bottom: 10 },
  top: { top: 64 },
  chip: {
    flexShrink: 1,
    maxWidth: "78%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  chipText: { color: "#fff", fontSize: 12, fontWeight: "600", flexShrink: 1 },
  mute: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
  },
});
