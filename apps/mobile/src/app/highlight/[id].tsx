import { useEffect, useState } from "react";
import {
  Dimensions,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, router } from "expo-router";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { StoryItem } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Empty, Loading } from "@/components/ui";

const { width: W, height: H } = Dimensions.get("window");

export default function HighlightViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [title, setTitle] = useState("Highlight");
  const [items, setItems] = useState<StoryItem[]>([]);
  const [index, setIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    void api
      .getHighlight(id)
      .then((h) => {
        setTitle(h.title);
        setItems(h.items);
        setIndex(0);
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <Loading />;
  if (!items.length) {
    return (
      <View style={styles.screen}>
        <Stack.Screen options={{ title, headerShown: true }} />
        <Empty title="Empty highlight" />
      </View>
    );
  }

  const current = items[index]!;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title, headerShown: true }} />
      <Pressable
        style={styles.media}
        onPress={() => {
          if (index < items.length - 1) setIndex((i) => i + 1);
          else router.back();
        }}
      >
        <View style={styles.frame}>
          <Image
            source={{ uri: mediaUrl(current.imageUrl) }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={150}
          />
        </View>
        <View style={styles.progress}>
          {items.map((_, i) => (
            <View
              key={i}
              style={[styles.bar, i <= index && styles.barActive]}
            />
          ))}
        </View>
        <Text style={styles.caption} numberOfLines={2}>
          {current.caption || title}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  media: {
    width: W,
    height: H - 100,
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  // Fixed 9:16 story frame, centred; media covers it.
  frame: {
    position: "absolute",
    top: 0,
    height: H - 100,
    width: ((H - 100) * 9) / 16,
    left: (W - ((H - 100) * 9) / 16) / 2,
    overflow: "hidden",
    backgroundColor: "#111",
  },
  progress: {
    position: "absolute",
    top: space.md,
    left: space.md,
    right: space.md,
    flexDirection: "row",
    gap: 4,
  },
  bar: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  barActive: { backgroundColor: "#fff" },
  caption: {
    color: "#fff",
    padding: space.lg,
    fontSize: 14,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
});
