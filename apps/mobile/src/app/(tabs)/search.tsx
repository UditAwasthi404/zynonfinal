import { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { PostItem, ProfileListUser } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Button, Empty, Field, Loading } from "@/components/ui";

export default function SearchScreen() {
  const { width } = useWindowDimensions();
  const tile = (width - 2) / 3;
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ProfileListUser[]>([]);
  const [explore, setExplore] = useState<PostItem[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [exploreLoading, setExploreLoading] = useState(true);

  useEffect(() => {
    void api
      .getExplore({ limit: 30 })
      .then((page) => setExplore(page.items))
      .catch(() => setExplore([]))
      .finally(() => setExploreLoading(false));
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 1) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => {
      void api.searchProfiles(term).then(setResults).catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const searching = q.trim().length > 0;

  return (
    <View style={styles.screen}>
      <View style={styles.searchWrap}>
        <Field
          value={q}
          onChangeText={setQ}
          placeholder="Search people"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      {searching ? (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Empty
              title="No people found"
              subtitle="Try another username."
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <Pressable
                style={styles.user}
                onPress={() => router.push(`/user/${item.username}`)}
              >
                <Avatar
                  uri={item.avatarUrl}
                  name={item.fullName || item.username}
                  size={44}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>
                    {item.fullName || item.username}
                  </Text>
                  <Text style={styles.handle}>@{item.username}</Text>
                </View>
              </Pressable>
              <Button
                label={item.isFollowing ? "Following" : "Follow"}
                variant={item.isFollowing ? "secondary" : "primary"}
                disabled={busy === item.username}
                onPress={() => {
                  setBusy(item.username);
                  void (async () => {
                    try {
                      if (item.isFollowing) await api.unfollow(item.username);
                      else await api.follow(item.username);
                      setResults((prev) =>
                        prev.map((x) =>
                          x.id === item.id
                            ? { ...x, isFollowing: !item.isFollowing }
                            : x,
                        ),
                      );
                    } finally {
                      setBusy(null);
                    }
                  })();
                }}
              />
            </View>
          )}
        />
      ) : exploreLoading ? (
        <Loading />
      ) : (
        <FlatList
          data={explore}
          keyExtractor={(item) => item.id}
          numColumns={3}
          ListHeaderComponent={
            <Text style={styles.exploreTitle}>Explore</Text>
          }
          ListEmptyComponent={
            <Empty
              title="Nothing to explore yet"
              subtitle="New posts from the community show up here."
            />
          }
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
  searchWrap: { padding: space.lg, paddingBottom: space.sm },
  list: { paddingHorizontal: space.lg, paddingBottom: 40 },
  exploreTitle: {
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  user: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  name: { fontSize: 15, fontWeight: "600", color: colors.text },
  handle: { fontSize: 13, color: colors.muted },
});
