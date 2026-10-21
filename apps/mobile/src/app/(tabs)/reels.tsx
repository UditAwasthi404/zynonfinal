import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import { api } from "@/lib/api";
import { haptics } from "@/lib/haptics";
import { toast } from "@/lib/toast";
import { CommentsSheet } from "@/components/comments-sheet";
import { HeartBurst } from "@/components/heart-burst";
import { mediaUrl } from "@/lib/config";
import { getExpoAv } from "@/lib/safe-native";
import type { PostItem } from "@/lib/types";
import { space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Avatar, Empty } from "@/components/ui";
import { ReelSkeleton } from "@/components/skeleton";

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

function compact(n?: number) {
  if (!n) return "";
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}K`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

function RailButton({
  icon,
  label,
  count,
  color = "#fff",
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  count?: number;
  color?: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={styles.railItem}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={30} color={color} style={styles.railIcon} />
      {count ? <Text style={styles.railCount}>{compact(count)}</Text> : null}
    </Pressable>
  );
}

function ReelSlide({
  post,
  active,
  preload = false,
  onUpdate,
}: {
  post: PostItem;
  active: boolean;
  /** Next slide: create the player and buffer, but don't play. */
  preload?: boolean;
  onUpdate: (next: PostItem) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const likeBusy = useRef(false);

  async function toggleLike(forceOn = false) {
    if (likeBusy.current || post.likedByViewer === undefined) return;
    const next = forceOn ? true : !post.likedByViewer;
    if (next === post.likedByViewer) return;
    likeBusy.current = true;
    if (next) haptics.tap();
    const prev = post;
    onUpdate({
      ...post,
      likedByViewer: next,
      likesCount: Math.max(0, (post.likesCount ?? 0) + (next ? 1 : -1)),
    });
    try {
      const res = next
        ? await api.likePost(post.id)
        : await api.unlikePost(post.id);
      onUpdate({ ...prev, likedByViewer: res.liked, likesCount: res.likesCount });
    } catch {
      onUpdate(prev);
      toast.error("Couldn't like. Try again.");
    } finally {
      likeBusy.current = false;
    }
  }

  async function toggleSave() {
    if (post.savedByViewer === undefined) return;
    const prev = post;
    const next = !post.savedByViewer;
    haptics.tap();
    onUpdate({ ...post, savedByViewer: next });
    try {
      if (next) await api.savePost(post.id);
      else await api.unsavePost(post.id);
      if (next) toast.success("Saved");
    } catch {
      onUpdate(prev);
      toast.error("Couldn't save. Try again.");
    }
  }

  async function share() {
    const url = Linking.createURL(`/p/${post.id}`);
    try {
      await Share.share({ message: post.caption ? `${post.caption}\n${url}` : url, url });
    } catch {
      /* dismissed */
    }
  }

  function openAudio() {
    const q = new URLSearchParams({ remixOf: post.id, mode: "reel" });
    if (post.audioTitle) q.set("audioTitle", post.audioTitle);
    if (post.audioUrl) q.set("audioUrl", post.audioUrl);
    router.push(`/create?${q.toString()}` as `/create?${string}`);
  }

  const isVideo = post.mediaType === "VIDEO";
  const player = useVideoPlayer(
    isVideo && (active || preload) ? mediaUrl(post.imageUrl) : null,
    (p) => {
      p.loop = true;
      p.muted = false;
      // Duck original sound under an attached song.
      p.volume = post.audioUrl ? 0.35 : 1;
      // Playback is driven by `active` below; a preloaded player just buffers.
    },
  );
  const [paused, setPaused] = useState(false);
  const [burst, setBurst] = useState(0);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useAttachedSong(
    post.audioUrl ? mediaUrl(post.audioUrl) : null,
    active && !paused,
  );

  // Leaving the slide always resumes for next time.
  useEffect(() => {
    if (!active) setPaused(false);
  }, [active]);

  useEffect(() => {
    if (!isVideo) return;
    if (active && !paused) player.play();
    else player.pause();
  }, [player, isVideo, active, paused]);

  useEffect(
    () => () => {
      if (tapTimer.current) clearTimeout(tapTimer.current);
    },
    [],
  );

  function onMediaPress() {
    const now = Date.now();
    if (now - lastTap.current < 260) {
      // Double tap → like + heart (never unlikes, like Instagram).
      lastTap.current = 0;
      if (tapTimer.current) clearTimeout(tapTimer.current);
      setBurst(now);
      if (post.likedByViewer) haptics.tap();
      else void toggleLike(true);
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => setPaused((p) => !p), 260);
  }

  return (
    <View style={styles.slide}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onMediaPress}
        accessibilityLabel={paused ? "Play" : "Pause"}
      >
        {isVideo ? (
          <VideoView
            player={player}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            nativeControls={false}
          />
        ) : (
          <Image
            source={mediaUrl(post.imageUrl)}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
          />
        )}
        {paused ? (
          <View style={styles.pauseBadge} pointerEvents="none">
            <Ionicons name="play" size={44} color="#fff" />
          </View>
        ) : null}
        <HeartBurst trigger={burst} size={110} />
      </Pressable>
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

      <View style={styles.rail}>
        <RailButton
          icon={post.likedByViewer ? "heart" : "heart-outline"}
          color={post.likedByViewer ? colors.accent : "#fff"}
          label={post.likedByViewer ? "Unlike" : "Like"}
          count={post.likesCount}
          onPress={() => void toggleLike()}
        />
        <RailButton
          icon="chatbubble-outline"
          label="Comments"
          count={post.commentsCount}
          onPress={() => setCommentsOpen(true)}
        />
        <RailButton icon="paper-plane-outline" label="Share" onPress={() => void share()} />
        <RailButton
          icon={post.savedByViewer ? "bookmark" : "bookmark-outline"}
          label={post.savedByViewer ? "Unsave" : "Save"}
          onPress={() => void toggleSave()}
        />
        <Pressable
          onPress={openAudio}
          style={styles.disc}
          accessibilityRole="button"
          accessibilityLabel={post.audioTitle ? `Use audio: ${post.audioTitle}` : "Use this audio"}
        >
          {post.author?.avatarUrl ? (
            <Image source={mediaUrl(post.author.avatarUrl)} style={styles.discImg} />
          ) : (
            <Ionicons name="musical-notes" size={16} color="#fff" />
          )}
        </Pressable>
      </View>

      <CommentsSheet
        postId={post.id}
        visible={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        onCountChange={(count) => onUpdate({ ...post, commentsCount: count })}
      />
    </View>
  );
}

export default function ReelsScreen() {
  const styles = useStyles();
  const [rail, setRail] = useState<Rail>("foryou");
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [focusStop, setFocusStop] = useState(false);
  const [pageH, setPageH] = useState(0);
  const insets = useSafeAreaInsets();
  const [focused, setFocused] = useState(true);
  const loadingMore = useRef(false);

  // Pause everything when the Reels tab loses focus (audit: audio kept
  // playing after switching tabs).
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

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
    if (!current || focusStop || !focused) return;
    void api.recordReelWatch(current.id).then((r) => {
      if (r.focusStop) setFocusStop(true);
    });
  }, [index, items, focusStop, focused]);

  if (loading && !items.length) return <ReelSkeleton />;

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
    <View
      style={styles.screen}
      onLayout={(e) => setPageH(Math.round(e.nativeEvent.layout.height))}
    >
      <View
        style={[styles.rails, { paddingTop: insets.top + 8 }]}
        pointerEvents="box-none"
      >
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
      {pageH > 0 ? (
        <FlatList
          data={items}
          pagingEnabled
          decelerationRate="fast"
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          // Every slide is exactly one measured screen, so paging always
          // lands on a whole reel (the old SCREEN_H-160 guess drifted).
          getItemLayout={(_, i) => ({ length: pageH, offset: pageH * i, index: i })}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews
          onEndReachedThreshold={2}
          onEndReached={() => {
            if (cursor) void load(rail, false);
          }}
          onMomentumScrollEnd={(e) => {
            const i = Math.round(e.nativeEvent.contentOffset.y / pageH);
            if (i !== index) setIndex(i);
          }}
          renderItem={({ item, index: i }) => (
            <View style={{ height: pageH }}>
              <ReelSlide
                post={item}
                active={focused && i === index}
                preload={i === index + 1}
                onUpdate={(next) =>
                  setItems((prev) => prev.map((p) => (p.id === next.id ? next : p)))
                }
              />
            </View>
          )}
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: "#000" },
    rails: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 5,
      flexDirection: "row",
      justifyContent: "center",
      gap: 16,
      paddingBottom: 10,
    },
    railBtn: { paddingHorizontal: 8 },
    railLabel: {
      color: "#ffffff99",
      fontWeight: "700",
      fontSize: 15,
      textShadowColor: "rgba(0,0,0,0.5)",
      textShadowRadius: 6,
    },
    railLabelActive: { color: "#fff" },
    slide: {
      flex: 1,
      backgroundColor: "#000",
      justifyContent: "flex-end",
    },
    pauseBadge: {
      position: "absolute",
      alignSelf: "center",
      top: "45%",
      backgroundColor: "rgba(0,0,0,0.35)",
      borderRadius: 999,
      padding: 16,
    },
    rail: {
      position: "absolute",
      right: 8,
      bottom: space.lg,
      alignItems: "center",
      gap: 18,
    },
    railItem: { alignItems: "center", gap: 2 },
    railIcon: {
      textShadowColor: "rgba(0,0,0,0.45)",
      textShadowRadius: 6,
    },
    railCount: { color: "#fff", fontSize: 12, fontWeight: "700" },
    disc: {
      width: 34,
      height: 34,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: "#fff",
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "#222",
    },
    discImg: { width: "100%", height: "100%" },
    meta: {
      paddingRight: 72,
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
  }),
);
