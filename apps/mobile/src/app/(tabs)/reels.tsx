import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dimensions,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { FlashList } from "@shopify/flash-list";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import { getExpoAv } from "@/lib/safe-native";
import type { PostItem } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Empty, Loading } from "@/components/ui";

const { height: SCREEN_H } = Dimensions.get("window");
const REEL_H = Math.max(520, SCREEN_H - 160);

type Rail = "foryou" | "following";

/** Loop the reel's attached song (audioUrl) while the slide is active. */
function useAttachedSong(url: string | null, active: boolean) {
  useEffect(() => {
    if (!active || !url) return;
    let cancelled = false;
    let sound: { unloadAsync: () => Promise<unknown> } | null = null;
    void (async () => {
      const av = await getExpoAv();
      if (!av || cancelled) return;
      try {
        await av.Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          allowsRecordingIOS: false,
        });
        const created = await av.Audio.Sound.createAsync(
          { uri: url },
          { shouldPlay: true, isLooping: true },
        );
        if (cancelled) {
          void created.sound.unloadAsync();
          return;
        }
        sound = created.sound;
      } catch {
        /* song is optional — keep the reel playing */
      }
    })();
    return () => {
      cancelled = true;
      void sound?.unloadAsync().catch(() => undefined);
    };
  }, [url, active]);
}

function ReelSlide({
  post,
  active,
}: {
  post: PostItem;
  active: boolean;
}) {
  const isVideo = post.mediaType === "VIDEO";
  const player = useVideoPlayer(
    isVideo && active ? mediaUrl(post.imageUrl) : null,
    (p) => {
      p.loop = true;
      p.muted = false;
      // Duck original sound under an attached song.
      p.volume = post.audioUrl ? 0.35 : 1;
      p.play();
    },
  );
  useAttachedSong(post.audioUrl ? mediaUrl(post.audioUrl) : null, active);

  useEffect(() => {
    if (!active || !isVideo) return;
    void api.recordReelWatch(post.id).catch(() => undefined);
  }, [active, isVideo, post.id]);

  return (
    <View style={styles.slide}>
      {isVideo ? (
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          nativeControls={false}
        />
      ) : (
        <Image
          source={mediaUrl(post.imageUrl)}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
        />
      )}
      <View style={styles.meta}>
        {post.author ? (
          <Pressable
            style={styles.authorRow}
            onPress={() => router.push(`/user/${post.author!.username}`)}
          >
            <Avatar
              uri={post.author.avatarUrl}
              name={post.author.username}
              size={36}
            />
            <Text style={styles.author}>@{post.author.username}</Text>
          </Pressable>
        ) : null}
        {post.remixOfId ? (
          <Text style={styles.remix}>Remix · credit chain</Text>
        ) : null}
        {post.audioTitle ? (
          <Text style={styles.audio}>♪ {post.audioTitle}</Text>
        ) : null}
        {post.caption ? (
          <Text style={styles.caption} numberOfLines={3}>
            {post.caption}
          </Text>
        ) : null}
        <Pressable
          style={styles.remixBtn}
          onPress={() => {
            const q = new URLSearchParams({
              remixOf: post.id,
              mode: "reel",
            });
            if (post.audioTitle) q.set("audioTitle", post.audioTitle);
            if (post.audioUrl) q.set("audioUrl", post.audioUrl);
            router.push(`/create?${q.toString()}` as `/create?${string}`);
          }}
        >
          <Ionicons name="git-branch-outline" size={16} color="#fff" />
          <Text style={styles.remixBtnText}>Remix</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function ReelsScreen() {
  const [rail, setRail] = useState<Rail>("foryou");
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [focusStop, setFocusStop] = useState(false);
  const loadingMore = useRef(false);

  const load = useCallback(
    async (mode: Rail, reset: boolean) => {
      if (!reset && loadingMore.current) return;
      if (!reset) loadingMore.current = true;
      if (reset) setLoading(true);
      try {
        const page =
          mode === "following"
            ? await api.getReelsFollowing({
                cursor: reset ? undefined : cursor ?? undefined,
                limit: 8,
              })
            : await api.getReelsForYou({
                cursor: reset ? undefined : cursor ?? undefined,
                limit: 8,
              });
        setItems((prev) => (reset ? page.items : [...prev, ...page.items]));
        setCursor(page.nextCursor);
        if (reset) setIndex(0);
      } catch {
        if (reset) setItems([]);
      } finally {
        setLoading(false);
        loadingMore.current = false;
      }
    },
    [cursor],
  );

  useEffect(() => {
    setCursor(null);
    void load(rail, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rail]);

  useEffect(() => {
    const current = items[index];
    if (!current || focusStop) return;
    void api.recordReelWatch(current.id).then((r) => {
      if (r.focusStop) setFocusStop(true);
    });
  }, [index, items, focusStop]);

  if (loading && !items.length) return <Loading />;

  if (focusStop) {
    return (
      <View style={styles.center}>
        <Text style={styles.focusTitle}>Focus stop</Text>
        <Text style={styles.focusSub}>
          You’ve hit your Reels limit for this hour.
        </Text>
        <Pressable onPress={() => setFocusStop(false)}>
          <Text style={styles.focusCta}>Continue anyway</Text>
        </Pressable>
      </View>
    );
  }

  if (!items.length) {
    return (
      <Empty
        title="No reels yet"
        subtitle="Switch to Following or share a Reel from Create."
      />
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.rails}>
        {(
          [
            ["foryou", "For You"],
            ["following", "Following"],
          ] as const
        ).map(([id, label]) => (
          <Pressable key={id} onPress={() => setRail(id)} style={styles.railBtn}>
            <Text
              style={[
                styles.railLabel,
                rail === id && styles.railLabelActive,
              ]}
            >
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <FlashList
        data={items}
        pagingEnabled
        showsVerticalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        onEndReached={() => {
          if (cursor) void load(rail, false);
        }}
        onViewableItemsChanged={({ viewableItems }) => {
          const first = viewableItems[0];
          if (first?.index != null) setIndex(first.index);
        }}
        viewabilityConfig={{ itemVisiblePercentThreshold: 80 }}
        renderItem={({ item, index: i }) => (
          <View style={{ height: REEL_H }}>
            <ReelSlide post={item} active={i === index} />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  rails: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    paddingVertical: 10,
    backgroundColor: "#000",
  },
  railBtn: { paddingHorizontal: 8 },
  railLabel: { color: "#ffffff88", fontWeight: "600", fontSize: 14 },
  railLabelActive: { color: "#fff" },
  slide: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "flex-end",
  },
  meta: {
    padding: space.md,
    paddingBottom: space.lg,
    backgroundColor: "transparent",
  },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  author: { color: "#fff", fontWeight: "700" },
  remix: { color: "#ffffff99", fontSize: 11, marginBottom: 4, fontWeight: "600" },
  audio: { color: "#ffffffcc", fontSize: 12, marginBottom: 4 },
  caption: { color: "#fff", fontSize: 14, lineHeight: 20 },
  remixBtn: {
    marginTop: 10,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.18)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  remixBtnText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
    backgroundColor: "#000",
    gap: 8,
  },
  focusTitle: { fontSize: 20, fontWeight: "700", color: "#fff" },
  focusSub: { color: "#ffffff99", textAlign: "center" },
  focusCta: { marginTop: 8, color: colors.accent, fontWeight: "700" },
});
