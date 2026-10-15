import { useCallback, useEffect, useState, memo } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { FlashList } from "@shopify/flash-list";
import { router, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@zynon/shared";
import { api } from "@/lib/api";
import {
  cachePeek,
  cachedQuery,
  ensureCacheHydrated,
} from "@/lib/query-cache";
import type { PostItem, StoryTrayGroup } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { onMobilePostUploaded } from "@/lib/upload-queue";
import { useHomeFeed } from "@/hooks/use-home-feed";
import { PostCard } from "@/components/post-card";
import { Avatar, Empty, Loading } from "@/components/ui";

const FeedRow = memo(function FeedRow({
  post,
  onUpdated,
}: {
  post: PostItem;
  onUpdated: (next: PostItem) => void;
}) {
  return <PostCard post={post} onUpdated={onUpdated} />;
});

export default function HomeScreen() {
  const { user } = useAuth();
  const client = useQueryClient();
  const {
    items,
    isLoading,
    isRefreshing,
    refetch,
    onEndReached,
    patchItem,
  } = useHomeFeed(Boolean(user));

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
      client.setQueryData(queryKeys.feed.home(), (data: unknown) => {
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
  }, [client]);

  const renderItem = useCallback(
    ({ item }: { item: PostItem }) => (
      <FeedRow post={item} onUpdated={patchItem} />
    ),
    [patchItem],
  );

  const keyExtractor = useCallback((item: PostItem) => item.id, []);

  const listHeader = (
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
  );

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: "Zynon",
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable onPress={() => router.push("/create")} hitSlop={8}>
                <Ionicons
                  name="add-circle-outline"
                  size={26}
                  color={colors.accent}
                />
              </Pressable>
              <Pressable
                onPress={() => router.push("/messages")}
                hitSlop={8}
                style={{ marginLeft: 14 }}
              >
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={24}
                  color={colors.text}
                />
              </Pressable>
            </View>
          ),
        }}
      />

      {isLoading ? (
        <Loading />
      ) : (
        <FlashList
          data={items}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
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
  list: { padding: space.lg, paddingBottom: 40 },
  headerActions: { flexDirection: "row", alignItems: "center", marginRight: 4 },
  stories: { marginBottom: space.md },
  storyItem: { width: 72, alignItems: "center" },
  storyRing: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  storyRingMuted: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.border,
  },
  storyLabel: {
    marginTop: 4,
    fontSize: 11,
    color: colors.muted,
    maxWidth: 72,
    textAlign: "center",
  },
});
