import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { InstantItem } from "@/lib/types";
import { Avatar } from "./ui";

function ago(iso: string) {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h`;
}

/**
 * Tap-through viewer for friends' instants. Each one is marked seen as it
 * shows; `onClose` gets the ids that were seen so the tray can drop them.
 */
export function InstantsViewer({
  items,
  onClose,
}: {
  items: InstantItem[] | null;
  onClose: (seenIds: string[]) => void;
}) {
  return (
    <Modal
      visible={items !== null && items.length > 0}
      animationType="fade"
      onRequestClose={() => onClose([])}
      statusBarTranslucent
    >
      {items && items.length > 0 ? (
        <ViewerBody items={items} onClose={onClose} />
      ) : null}
    </Modal>
  );
}

function ViewerBody({
  items,
  onClose,
}: {
  items: InstantItem[];
  onClose: (seenIds: string[]) => void;
}) {
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const current = items[index]!;
  const seenIds = items.slice(0, index + 1).map((i) => i.id);

  useEffect(() => {
    void api.viewInstant(current.id).catch(() => undefined);
  }, [current.id]);

  function next() {
    if (index + 1 < items.length) setIndex(index + 1);
    else onClose(seenIds);
  }

  return (
    <Pressable
      style={styles.screen}
      onPress={next}
      accessibilityLabel="Next instant"
    >
      <Image
        source={{ uri: mediaUrl(current.imageUrl) }}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        recyclingKey={current.id}
      />
      {current.caption ? (
        <Text style={styles.caption}>{current.caption}</Text>
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <View style={styles.segments}>
          {items.map((i, n) => (
            <View
              key={i.id}
              style={[styles.segment, n <= index && styles.segmentOn]}
            />
          ))}
        </View>
        <View style={styles.header}>
          <Avatar
            uri={current.user.avatarUrl}
            name={current.user.username}
            size={32}
          />
          <Text style={styles.username}>{current.user.username}</Text>
          <Text style={styles.time}>{ago(current.createdAt)}</Text>
          {current.audience === "CLOSE_FRIENDS" ? (
            <View style={styles.cfBadge}>
              <Ionicons name="star" size={10} color="#fff" />
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          <Pressable
            onPress={() => onClose(seenIds)}
            hitSlop={12}
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  top: { position: "absolute", left: 12, right: 12 },
  segments: { flexDirection: "row", gap: 4 },
  segment: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  segmentOn: { backgroundColor: "#fff" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
  },
  username: { color: "#fff", fontWeight: "700", fontSize: 14 },
  time: { color: "rgba(255,255,255,0.7)", fontSize: 13 },
  cfBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#1fb141",
    alignItems: "center",
    justifyContent: "center",
  },
  caption: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "45%",
    backgroundColor: "rgba(0,0,0,0.55)",
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
});
