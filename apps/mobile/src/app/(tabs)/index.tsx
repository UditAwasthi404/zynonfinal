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
import { router, Stack, useFocusEffect } from "expo-router";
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
import { colors, radius, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { onMobilePostUploaded } from "@/lib/upload-queue";
import { useHomeFeed } from "@/hooks/use-home-feed";
import { NotesTray } from "@/components/notes-tray";
import { PostCard } from "@/components/post-card";
import { FeedSkeleton } from "@/components/skeleton";
import { UploadBanner } from "@/components/upload-banner";
import { Avatar, Empty } from "@/components/ui";

const FEED_MODES: { id: FeedMode; label: string }[] = [
  { id: "FOLLOWING", label: "Following" },
  { id: "FAVORITES", label: "Favorites" },
  { id: "LATEST", label: "Latest" },
  { id: "SUGGESTED", label: "Suggested" },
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
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.modeRow}
      >
        {FEED_MODES.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => setMode(m.id)}
            style={[styles.modeChip, mode === m.id && styles.modeChipActive]}
          >
            <Text
              style={[
                styles.modeChipText,
                mode === m.id && styles.modeChipTextActive,
              ]}
            >
              {m.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <NotesTray />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.stories}
        contentContainerStyle={{ gap: 12, paddingVertical: 8 }}
      >
        <Pressable
          style={styles.storyItem}
          onPress={() => router.push("/create")}
        >
          <View style={styles.storyRingMuted}>
            <Avatar
              uri={user?.avatarUrl}
              name={user?.fullName || user?.username || "You"}
              size={56}
            />
          </View>
          <Text style={styles.storyLabel}>Your story</Text>
        </Pressable>
        {stories
          .filter((g) => g.user.id !== user?.id)
          .map((g) => (
            <Pressable
              key={g.user.id}
              style={styles.storyItem}
              onPress={() => router.push(`/story/${g.user.id}`)}
            >
              <View
                style={g.hasUnseen ? styles.storyRing : styles.storyRingMuted}
              >
                <Avatar
                  uri={g.user.avatarUrl}
                  name={g.user.fullName || g.user.username}
                  size={56}
                />
              </View>
              <Text style={styles.storyLabel} numberOfLines={1}>
                {g.user.username}
              </Text>
            </Pressable>
          ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: "Zynon",
          headerTitleStyle: {
            fontWeight: "800",
            fontSize: 22,
            color: colors.text,
          },
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable onPress={() => router.push("/create")} hitSlop={10}>
                <Ionicons
                  name="add-circle-outline"
                  size={26}
                  color={colors.text}
                />
              </Pressable>
              <Pressable
                onPress={() => router.push("/messages")}
                hitSlop={10}
                style={{ marginLeft: 16 }}
              >
                <Ionicons
                  name="paper-plane-outline"
                  size={23}
                  color={colors.text}
                />
              </Pressable>
            </View>
          ),
        }}
      />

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
            />
          }
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <Empty
              title="Your feed is quiet"
              subtitle="Follow people or share your first post."
            />
          }
          onEndReached={onEndReached}
          onEndReachedThreshold={0.4}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { paddingBottom: 48 },
  headerActions: { flexDirection: "row", alignItems: "center", marginRight: 8 },
  modeRow: {
    gap: 8,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  modeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.soft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  modeChipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  modeChipText: { fontSize: 13, fontWeight: "600", color: colors.muted },
  modeChipTextActive: { color: colors.accent },
  stories: {
    marginBottom: 4,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingHorizontal: space.md,
  },
  storyItem: { width: 76, alignItems: "center" },
  storyRing: {
    padding: 2.5,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  storyRingMuted: {
    padding: 2.5,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.border,
  },
  storyLabel: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: "500",
    color: colors.muted,
    maxWidth: 72,
    textAlign: "center",
  },
});
