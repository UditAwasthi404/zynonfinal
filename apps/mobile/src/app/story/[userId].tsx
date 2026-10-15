import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { StoryTrayGroup } from "@/lib/types";
import { Loading } from "@/components/ui";

export default function StoryViewerScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const [groups, setGroups] = useState<StoryTrayGroup[]>([]);
  const [itemIdx, setItemIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api
      .storiesTray()
      .then(setGroups)
      .finally(() => setLoading(false));
  }, []);

  const group = useMemo(
    () => groups.find((g) => g.user.id === userId),
    [groups, userId],
  );
  const item = group?.items[itemIdx];
  const isVideo = item?.mediaType === "VIDEO";
  const media = item ? mediaUrl(item.imageUrl) : null;

  const player = useVideoPlayer(isVideo && media ? media : null, (p) => {
    p.loop = false;
    p.muted = true;
    p.play();
  });

  useEffect(() => {
    if (!item) return;
    void api.viewStory(item.id).catch(() => undefined);

    if (isVideo) {
      const sub = player.addListener("playToEnd", () => {
        if (!group) return;
        if (itemIdx < group.items.length - 1) setItemIdx((i) => i + 1);
        else router.back();
      });
      return () => sub.remove();
    }

    const t = setTimeout(() => {
      if (!group) return;
      if (itemIdx < group.items.length - 1) setItemIdx((i) => i + 1);
      else router.back();
    }, 5000);
    return () => clearTimeout(t);
  }, [item?.id, itemIdx, group, isVideo, player]);

  if (loading) return <Loading />;
  if (!group || !item || !media) {
    return (
      <SafeAreaView style={styles.screen}>
        <Pressable onPress={() => router.back()} style={styles.close}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
        <Text style={styles.empty}>No stories</Text>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.top}>
        <View style={styles.bars}>
          {group.items.map((s, i) => (
            <View key={s.id} style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  { width: i <= itemIdx ? "100%" : "0%" },
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.meta}>
          <Text style={styles.user}>@{group.user.username}</Text>
          <Pressable onPress={() => router.back()}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>
      </SafeAreaView>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={(e) => {
          const x = e.nativeEvent.locationX;
          if (x < 120) {
            if (itemIdx > 0) setItemIdx((i) => i - 1);
          } else if (itemIdx < group.items.length - 1) {
            setItemIdx((i) => i + 1);
          } else {
            router.back();
          }
        }}
      >
        {isVideo ? (
          <VideoView
            player={player}
            style={styles.image}
            contentFit="contain"
            nativeControls={false}
          />
        ) : (
          <Image
            source={{ uri: media }}
            style={styles.image}
            contentFit="contain"
          />
        )}
      </Pressable>
      {item.caption ? (
        <Text style={styles.caption}>{item.caption}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  top: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2 },
  bars: { flexDirection: "row", gap: 4, paddingHorizontal: 12, paddingTop: 8 },
  barTrack: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    backgroundColor: "rgba(255,255,255,0.3)",
    overflow: "hidden",
  },
  barFill: { height: "100%", backgroundColor: "#fff" },
  meta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  user: { color: "#fff", fontWeight: "600" },
  close: { padding: 16 },
  closeText: { color: "#fff", fontSize: 18 },
  image: { width: "100%", height: "100%" },
  caption: {
    position: "absolute",
    bottom: 40,
    left: 16,
    right: 16,
    color: "#fff",
    textAlign: "center",
  },
  empty: { color: "#fff", textAlign: "center", marginTop: 80 },
});
