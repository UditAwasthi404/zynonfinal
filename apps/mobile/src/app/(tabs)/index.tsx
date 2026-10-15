import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/lib/api";
import type { PostItem, StoryTrayGroup } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { PostCard } from "@/components/post-card";
import { Avatar, Empty, Loading } from "@/components/ui";

export default function HomeScreen() {
  const { user } = useAuth();
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [stories, setStories] = useState<StoryTrayGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (reset = false) => {
    try {
      const [feed, tray] = await Promise.all([
        api.getFeed({ cursor: reset ? undefined : undefined, limit: 12 }),
        api.storiesTray().catch(() => [] as StoryTrayGroup[]),
      ]);
      setItems(feed.items);
      setCursor(feed.nextCursor);
      setStories(tray);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  async function loadMore() {
    if (!cursor) return;
    const page = await api.getFeed({ cursor, limit: 12 });
    setItems((prev) => [...prev, ...page.items]);
    setCursor(page.nextCursor);
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: "Zynon",
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable onPress={() => router.push("/create")} hitSlop={8}>
                <Ionicons name="add-circle-outline" size={26} color={colors.accent} />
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

      {loading ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load(true);
              }}
              tintColor={colors.accent}
            />
          }
          ListHeaderComponent={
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
                      style={
                        g.hasUnseen ? styles.storyRing : styles.storyRingMuted
                      }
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
          }
          ListEmptyComponent={
            <Empty
              title="Your feed is quiet"
              subtitle="Follow people or share your first post."
            />
          }
          renderItem={({ item }) => (
            <PostCard
              post={item}
              onUpdated={(next) =>
                setItems((prev) =>
                  prev.map((p) => (p.id === next.id ? next : p)),
                )
              }
            />
          )}
          onEndReached={() => void loadMore()}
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
