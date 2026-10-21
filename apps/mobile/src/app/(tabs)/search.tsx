import { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import type { PostItem, ProfileListUser } from "@/lib/types";
import { fonts, nav, space, type } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Avatar, Button, Empty, Field } from "@/components/ui";
import { GridTile } from "@/components/grid-tile";
import { GridSkeleton } from "@/components/skeleton";

export default function SearchScreen() {
  const styles = useStyles();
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
    if (term.length < 1 || term.startsWith("#")) {
      setResults([]);
      return;
    }
    const t = setTimeout(() => {
      void api.searchProfiles(term).then(setResults).catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const raw = q.trim();
  const tagQuery = raw.startsWith("#") ? raw.slice(1) : raw.startsWith("%23") ? raw.slice(3) : null;
  const searching = raw.length > 0 && !tagQuery;

  return (
    <View style={styles.screen}>
      <View style={styles.searchWrap}>
        <Field
          value={q}
          onChangeText={setQ}
          placeholder="Search people or #tags"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>

      {tagQuery && tagQuery.length > 0 ? (
        <View style={styles.list}>
          <Pressable
            style={styles.row}
            onPress={() =>
              router.push({
                pathname: "/tag/[name]",
                params: { name: tagQuery },
              })
            }
          >
            <Text style={styles.tagHit}>#{tagQuery}</Text>
            <Text style={styles.tagSub}>Open hashtag</Text>
          </Pressable>
          <Pressable
            style={styles.row}
            onPress={() => router.push("/map" as never)}
          >
            <Text style={styles.tagHit}>Map</Text>
            <Text style={styles.tagSub}>Browse places</Text>
          </Pressable>
        </View>
      ) : searching ? (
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
        <GridSkeleton count={15} />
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
              <GridTile
                url={item.imageUrl}
                mediaType={item.mediaType}
                size={tile}
              />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    searchWrap: {
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      paddingBottom: space.md,
    },
    list: {
      paddingHorizontal: space.lg,
      paddingBottom: nav.height + nav.bottom + 36,
    },
    tagHit: {
      color: colors.text,
      fontFamily: fonts.bodyBold,
      fontWeight: "700",
      fontSize: 16,
    },
    tagSub: { color: colors.muted, marginTop: 2, fontFamily: fonts.body },
    exploreTitle: {
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      ...type.overline,
      color: colors.muted,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    user: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
    name: {
      fontSize: 15,
      fontFamily: fonts.bodyBold,
      fontWeight: "700",
      color: colors.text,
    },
    handle: { fontSize: 13, fontFamily: fonts.body, color: colors.muted },
  }),
);
