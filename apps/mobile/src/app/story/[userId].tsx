import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { StoryItem, StoryTrayGroup } from "@/lib/types";
import { PeopleSheet } from "@/components/people-sheet";
import { Loading } from "@/components/ui";

export default function StoryViewerScreen() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const [groups, setGroups] = useState<StoryTrayGroup[]>([]);
  const [itemIdx, setItemIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [local, setLocal] = useState<Record<string, StoryItem>>({});
  const [sheet, setSheet] = useState<"viewers" | "likes" | null>(null);
  const [likeBusy, setLikeBusy] = useState(false);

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
  const baseItem = group?.items[itemIdx];
  const item = baseItem ? (local[baseItem.id] ?? baseItem) : undefined;
  const isVideo = item?.mediaType === "VIDEO";
  const media = item ? mediaUrl(item.imageUrl) : null;
  const paused = sheet !== null;

  const patchItem = useCallback(
    (id: string, patch: Partial<StoryItem>) => {
      setLocal((prev) => {
        const cur =
          prev[id] ??
          groups.flatMap((g) => g.items).find((s) => s.id === id);
        if (!cur) return prev;
        return { ...prev, [id]: { ...cur, ...patch } };
      });
    },
    [groups],
  );

  const player = useVideoPlayer(isVideo && media ? media : null, (p) => {
    p.loop = false;
    p.muted = true;
    p.play();
  });

  useEffect(() => {
    if (!item || paused) return;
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
  }, [item?.id, itemIdx, group, isVideo, player, paused]);

  const loadViewers = useCallback(
    () => api.storyViewers(item!.id),
    [item?.id],
  );
  const loadLikers = useCallback(
    () => api.storyLikers(item!.id),
    [item?.id],
  );

  async function toggleLike() {
    if (!item || item.isOwn || likeBusy) return;
    setLikeBusy(true);
    const next = !item.likedByViewer;
    patchItem(item.id, {
      likedByViewer: next,
      likesCount: Math.max(0, (item.likesCount ?? 0) + (next ? 1 : -1)),
    });
    try {
      const res = next
        ? await api.likeStory(item.id)
        : await api.unlikeStory(item.id);
      patchItem(item.id, {
        likedByViewer: res.liked,
        likesCount: res.likesCount,
      });
    } catch {
      patchItem(item.id, {
        likedByViewer: item.likedByViewer,
        likesCount: item.likesCount,
      });
    } finally {
      setLikeBusy(false);
    }
  }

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

  const viewsLabel =
    typeof item.viewsCount === "number"
      ? `${item.viewsCount} ${item.viewsCount === 1 ? "view" : "views"}`
      : "Views";
  const likesLabel =
    typeof item.likesCount === "number" && item.likesCount > 0
      ? `${item.likesCount} ${item.likesCount === 1 ? "like" : "likes"}`
      : null;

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
          if (paused) return;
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

      <SafeAreaView style={styles.footer} edges={["bottom"]}>
        {item.isOwn ? (
          <View style={styles.ownerRow}>
            <Pressable onPress={() => setSheet("viewers")}>
              <Text style={styles.stat}>{viewsLabel}</Text>
            </Pressable>
            {likesLabel ? (
              <Pressable onPress={() => setSheet("likes")}>
                <Text style={styles.stat}>{likesLabel}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <Pressable
            onPress={() => void toggleLike()}
            disabled={likeBusy}
            hitSlop={12}
            style={styles.likeBtn}
          >
            <Ionicons
              name={item.likedByViewer ? "heart" : "heart-outline"}
              size={32}
              color={item.likedByViewer ? "#ff3040" : "#fff"}
            />
          </Pressable>
        )}
      </SafeAreaView>

      <PeopleSheet
        visible={sheet === "viewers"}
        title="Views"
        onClose={() => setSheet(null)}
        load={loadViewers}
      />
      <PeopleSheet
        visible={sheet === "likes"}
        title="Likes"
        onClose={() => setSheet(null)}
        load={loadLikers}
      />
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
    bottom: 88,
    left: 16,
    right: 16,
    color: "#fff",
    textAlign: "center",
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  ownerRow: { flexDirection: "row", gap: 20, alignItems: "center" },
  stat: { color: "#fff", fontWeight: "700", fontSize: 15 },
  likeBtn: { alignSelf: "flex-start", padding: 4 },
  empty: { color: "#fff", textAlign: "center", marginTop: 80 },
});
