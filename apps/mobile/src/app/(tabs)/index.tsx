import { useCallback, useEffect, useRef, useState, memo } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { router, useFocusEffect } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@zynon/shared";
import { api } from "@/lib/api";
import {
  cachePeek,
  cachedQuery,
  ensureCacheHydrated,
} from "@/lib/query-cache";
import type { FeedMode, PostItem, StoryTrayGroup } from "@/lib/types";
import { fonts, grad, nav, radius, space } from "@/lib/theme";
import { haptics } from "@/lib/haptics";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { useAuth } from "@/providers/auth-provider";
import { onMobilePostUploaded } from "@/lib/upload-queue";
import { useHomeFeed } from "@/hooks/use-home-feed";
import { NotesTray } from "@/components/notes-tray";
import { InstantsWidget } from "@/components/instants-widget";
import { PostCard } from "@/components/post-card";
import { FeedSkeleton } from "@/components/skeleton";
import { UploadBanner } from "@/components/upload-banner";
import { Avatar, Button, Empty } from "@/components/ui";

const FEED_MODES: { id: FeedMode; label: string }[] = [
  { id: "FOLLOWING", label: "Following" },
  { id: "FAVORITES", label: "Favorites" },
  { id: "LATEST", label: "Latest" },
  { id: "SUGGESTED", label: "For you" },
];

const FeedRow = memo(function FeedRow({
  post,
  onUpdated,
  active,
}: {
  post: PostItem;
  onUpdated: (next: PostItem) => void;
  active: boolean;
}) {
  return <PostCard post={post} onUpdated={onUpdated} active={active} />;
});

/** Instagram: a post "plays" (video + song) once ≥60% of it is on screen. */
const VIEWABILITY = { itemVisiblePercentThreshold: 60, minimumViewTime: 150 };

export default function HomeScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const client = useQueryClient();
  const [mode, setMode] = useState<FeedMode>("FOLLOWING");
  const {
    items,
    isLoading,
    isRefreshing,
    refetch,
    onEndReached,
    patchItem,
  } = useHomeFeed(Boolean(user), mode);

  const [stories, setStories] = useState<StoryTrayGroup[]>(
    () => cachePeek<StoryTrayGroup[]>("stories:tray") ?? [],
  );

  useEffect(() => {
    void (async () => {
      await ensureCacheHydrated();
      const tray = await cachedQuery(
        "stories:tray",
        () => api.storiesTray(),
        60_000,
      ).catch(() => [] as StoryTrayGroup[]);
      setStories(tray);
    })();
  }, []);

  useEffect(() => {
    return onMobilePostUploaded((post) => {
      client.setQueryData(queryKeys.feed.home(mode), (data: unknown) => {
        const typed = data as
          | { pages: { items: PostItem[]; nextCursor: string | null }[]; pageParams: unknown[] }
          | undefined;
        if (!typed?.pages?.length) {
          return {
            pages: [{ items: [post], nextCursor: null }],
            pageParams: [null],
          };
        }
        const [first, ...rest] = typed.pages;
        if (first.items.some((p) => p.id === post.id)) return typed;
        return {
          ...typed,
          pages: [{ ...first, items: [post, ...first.items] }, ...rest],
        };
      });
    });
  }, [client, mode]);

  const [activeId, setActiveId] = useState<string | null>(null);
  // Leaving the tab pauses video + music (like switching away on Instagram).
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: { item: PostItem; isViewable: boolean }[] }) => {
      const first = viewableItems.find((v) => v.isViewable);
      setActiveId(first?.item?.id ?? null);
    },
  ).current;

  const renderItem = useCallback(
    ({ item }: { item: PostItem }) => (
      <FeedRow
        post={item}
        onUpdated={patchItem}
        active={focused && item.id === activeId}
      />
    ),
    [patchItem, activeId, focused],
  );

  const keyExtractor = useCallback((item: PostItem) => item.id, []);

  const listHeader = (
    <View style={styles.header}>
      <StoriesCard stories={stories} />

      <InstantsWidget />

      <View style={styles.card}>
        <View style={styles.cardHead}>
          <Text style={styles.cardKicker}>Notes</Text>
        </View>
        <NotesTray />
      </View>

      <View style={[styles.card, styles.composer]}>
        <View style={styles.composerRow}>
          <View style={styles.composerAvatar}>
            <Avatar
              uri={user?.avatarUrl}
              name={user?.fullName || user?.username || "You"}
              size={38}
            />
          </View>
          <Pressable
            style={styles.composerInput}
            onPress={() => router.push("/create")}
            accessibilityRole="button"
          >
            <Text style={styles.composerPlaceholder} numberOfLines={1}>
              Share something, @{user?.username ?? "you"}…
            </Text>
          </Pressable>
          <Button label="Create" size="sm" onPress={() => router.push("/create")} />
        </View>
        <View style={styles.quickRow}>
          <QuickAction
            icon="images-outline"
            label="Photo"
            onPress={() => router.push("/create")}
          />
          <QuickAction
            icon="film-outline"
            label="Reel"
            onPress={() => router.push({ pathname: "/create", params: { mode: "reel" } })}
          />
          <QuickAction
            icon="flash-outline"
            label="Instant"
            onPress={() => router.push("/instant")}
          />
          <QuickAction
            icon="radio-outline"
            label="Live"
            onPress={() => router.push("/live")}
          />
        </View>
      </View>

      <View style={styles.modes}>
        {FEED_MODES.map((m) => {
          const active = mode === m.id;
          return (
            <Pressable
              key={m.id}
              onPress={() => {
                if (active) return;
                haptics.select();
                setMode(m.id);
              }}
              style={styles.modeHit}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              {active ? (
                <LinearGradient
                  colors={[...grad.primary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.modeActive}
                />
              ) : null}
              <Text
                style={[styles.modeText, active && styles.modeTextActive]}
                numberOfLines={1}
              >
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <UploadBanner />

      {isLoading ? (
        <FeedSkeleton />
      ) : (
        <FlashList
          data={items}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          extraData={`${activeId}:${focused}`}
          viewabilityConfig={VIEWABILITY}
          onViewableItemsChanged={onViewableItemsChanged}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void refetch()}
              tintColor={colors.accent}
              colors={[colors.accent]}
              progressBackgroundColor={colors.surface}
            />
          }
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <Empty
                title="You're all caught up"
                subtitle="Follow people or switch feed mode to see more."
              />
              <View style={styles.emptyActions}>
                <Button label="Find people" onPress={() => router.push("/search")} />
                <Button
                  label="For you"
                  variant="secondary"
                  onPress={() => setMode("SUGGESTED")}
                />
              </View>
            </View>
          }
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
        />
      )}
    </View>
  );
}

function QuickAction({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.quick, pressed && styles.quickPressed]}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={15} color={colors.accent} />
      <Text style={styles.quickText}>{label}</Text>
    </Pressable>
  );
}

function StoryRing({
  unseen,
  children,
}: {
  unseen: boolean;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const { resolved } = useTheme();
  if (!unseen) return <View style={styles.ringSeen}>{children}</View>;
  return (
    <LinearGradient
      colors={[...(resolved === "dark" ? grad.story : grad.storyLight)]}
      start={{ x: 0, y: 1 }}
      end={{ x: 1, y: 0 }}
      style={styles.ring}
    >
      <View style={styles.ringInner}>{children}</View>
    </LinearGradient>
  );
}

function StoriesCard({ stories }: { stories: StoryTrayGroup[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();

  const own = stories.find((g) => g.user.id === user?.id);
  const others = stories
    .filter((g) => g.user.id !== user?.id)
    .sort((a, b) => Number(b.hasUnseen) - Number(a.hasUnseen));
  const unseen = others.filter((g) => g.hasUnseen).length;
  const firstUnseen = others.find((g) => g.hasUnseen) ?? others[0];

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.cardHeadLeft}>
          <Text style={styles.cardKicker}>Stories</Text>
          {unseen > 0 ? <View style={styles.liveDot} /> : null}
        </View>
        {firstUnseen ? (
          <Pressable
            onPress={() => router.push(`/story/${firstUnseen.user.id}`)}
            hitSlop={8}
            style={styles.watchAll}
          >
            <Text style={styles.watchAllText}>Watch all</Text>
            <Ionicons name="play" size={11} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.storyRow}
      >
        <Pressable
          style={styles.storyItem}
          onPress={() =>
            own?.items.length
              ? router.push(`/story/${user?.id}`)
              : router.push({ pathname: "/create", params: { mode: "story" } })
          }
          accessibilityLabel={own?.items.length ? "Your story" : "Add to your story"}
        >
          <View>
            <StoryRing unseen={Boolean(own?.hasUnseen)}>
              <Avatar
                uri={user?.avatarUrl}
                name={user?.fullName || user?.username || "You"}
                size={60}
              />
            </StoryRing>
            <LinearGradient
              colors={[...grad.primary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.storyPlus}
            >
              <Ionicons name="add" size={14} color="#fff" />
            </LinearGradient>
          </View>
          <Text style={styles.storyLabel} numberOfLines={1}>
            Your story
          </Text>
        </Pressable>

        {others.length === 0 ? (
          <View style={styles.storyEmpty}>
            <Text style={styles.storyEmptyTitle}>Share a moment</Text>
            <Text style={styles.storyEmptySub} numberOfLines={2}>
              Photos and videos disappear after 24 hours.
            </Text>
          </View>
        ) : null}

        {others.map((g) => (
          <Pressable
            key={g.user.id}
            style={[styles.storyItem, !g.hasUnseen && styles.storySeen]}
            onPress={() => router.push(`/story/${g.user.id}`)}
            accessibilityLabel={`${g.user.username}'s story${g.hasUnseen ? ", not seen yet" : ""}`}
          >
            <StoryRing unseen={g.hasUnseen}>
              <Avatar
                uri={g.user.avatarUrl}
                name={g.user.fullName || g.user.username}
                size={60}
              />
            </StoryRing>
            <Text
              style={[styles.storyLabel, !g.hasUnseen && styles.storyLabelSeen]}
              numberOfLines={1}
            >
              {g.user.username}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors, resolved) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    list: {
      paddingBottom: nav.height + nav.bottom + 36,
    },
    header: {
      paddingHorizontal: space.md,
      paddingTop: space.sm,
      paddingBottom: space.md,
      gap: space.md,
    },
    card: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      overflow: "hidden",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: resolved === "dark" ? 0.4 : 0.05,
      shadowRadius: 14,
      elevation: resolved === "dark" ? 0 : 1,
    },
    cardHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 14,
      paddingTop: 12,
    },
    cardHeadLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
    cardKicker: {
      fontFamily: fonts.monoBold,
      fontSize: 11,
      letterSpacing: 1.3,
      textTransform: "uppercase",
      color: colors.text,
    },
    liveDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.like,
    },
    watchAll: { flexDirection: "row", alignItems: "center", gap: 3 },
    watchAllText: {
      fontFamily: fonts.bodySemi,
      fontSize: 11,
      color: colors.muted,
    },

    storyRow: {
      gap: 14,
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 14,
    },
    storyItem: { width: 72, alignItems: "center" },
    storySeen: { opacity: 0.8 },
    ring: { padding: 2.5, borderRadius: 999 },
    ringInner: {
      padding: 2,
      borderRadius: 999,
      backgroundColor: colors.surface,
    },
    ringSeen: {
      padding: 2,
      margin: 2.5,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
    },
    storyPlus: {
      position: "absolute",
      right: 0,
      bottom: 0,
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: colors.surface,
    },
    storyLabel: {
      marginTop: 6,
      maxWidth: 72,
      fontFamily: fonts.bodySemi,
      fontSize: 11,
      color: colors.text,
      textAlign: "center",
    },
    storyLabelSeen: { color: colors.muted },
    storyEmpty: {
      justifyContent: "center",
      width: 220,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.soft,
    },
    storyEmptyTitle: {
      fontFamily: fonts.bodySemi,
      fontSize: 12,
      color: colors.text,
    },
    storyEmptySub: {
      marginTop: 2,
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.muted,
    },

    composer: { padding: 12 },
    composerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    composerAvatar: {
      padding: 1.5,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
    },
    composerInput: {
      flex: 1,
      height: 40,
      justifyContent: "center",
      paddingHorizontal: 14,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.soft,
    },
    composerPlaceholder: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.muted,
    },
    quickRow: {
      flexDirection: "row",
      gap: 8,
      marginTop: 12,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    quick: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.soft,
    },
    quickPressed: { backgroundColor: colors.hover },
    quickText: {
      fontFamily: fonts.bodySemi,
      fontSize: 12,
      color: colors.muted,
    },

    modes: {
      flexDirection: "row",
      gap: 4,
      padding: 4,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.soft,
    },
    modeHit: {
      flex: 1,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.pill,
      overflow: "hidden",
    },
    modeActive: {
      ...StyleSheet.absoluteFill,
      borderRadius: radius.pill,
    },
    modeText: {
      fontFamily: fonts.bodySemi,
      fontSize: 12,
      letterSpacing: -0.12,
      color: colors.muted,
    },
    modeTextActive: { color: "#fff" },

    emptyWrap: { paddingHorizontal: space.lg },
    emptyActions: {
      flexDirection: "row",
      justifyContent: "center",
      gap: 10,
      marginTop: -24,
    },
  }),
);
