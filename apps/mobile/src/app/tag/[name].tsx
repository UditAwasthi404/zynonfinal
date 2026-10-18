import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { Stack, useLocalSearchParams, router } from "expo-router";
import { Pressable } from "react-native";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { PostItem } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Button, Empty, Loading } from "@/components/ui";

export default function TagScreen() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const tag = decodeURIComponent(name ?? "").replace(/^#/, "");
  const { width } = useWindowDimensions();
  const tile = (width - 2) / 3;
  const [items, setItems] = useState<PostItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  const load = useCallback(
    async (opts?: { reset?: boolean }) => {
      if (!tag) return;
      try {
        const page = await api.postsByTag(tag, {
          cursor: opts?.reset ? undefined : cursor ?? undefined,
        });
        setItems((prev) =>
          opts?.reset ? page.items : [...prev, ...page.items],
        );
        setCursor(page.nextCursor);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [tag, cursor],
  );

  useEffect(() => {
    setLoading(true);
    setItems([]);
    setCursor(null);
    void api
      .postsByTag(tag)
      .then((page) => {
        setItems(page.items);
        setCursor(page.nextCursor);
      })
      .finally(() => setLoading(false));
    void api
      .hashtagFollowState(tag)
      .then((r) => setFollowing(r.following))
      .catch(() => setFollowing(false));
  }, [tag]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: `#${tag}`, headerShown: true }} />
      <View style={styles.headerRow}>
        <Text style={styles.subtitle}>Posts tagged #{tag}</Text>
        <Button
          label={following ? "Following" : "Follow"}
          size="sm"
          variant={following ? "secondary" : "primary"}
          loading={followBusy}
          onPress={() => {
            setFollowBusy(true);
            const op = following
              ? api.unfollowHashtag(tag)
              : api.followHashtag(tag);
            void op
              .then((r) => setFollowing(r.following))
              .finally(() => setFollowBusy(false));
          }}
        />
      </View>
      {loading ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p.id}
          numColumns={3}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void api.postsByTag(tag).then((page) => {
                  setItems(page.items);
                  setCursor(page.nextCursor);
                  setRefreshing(false);
                });
              }}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <Empty title="No posts yet" subtitle="Be the first to use this tag." />
          }
          onEndReached={() => {
            if (cursor) void load();
          }}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                item.author
                  ? router.push(`/user/${item.author.username}`)
                  : undefined
              }
            >
              <Image
                source={{ uri: mediaUrl(item.imageUrl) }}
                style={{ width: tile, height: tile, margin: 0.5 }}
                contentFit="cover"
              />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingRight: space.md,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  subtitle: {
    flex: 1,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    fontSize: 13,
    color: colors.muted,
  },
});
