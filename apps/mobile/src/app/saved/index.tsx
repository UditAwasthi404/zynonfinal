import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Stack } from "expo-router";
import { api } from "@/lib/api";
import type { PostItem, SaveCollection } from "@/lib/types";
import { radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Button, Empty, Field } from "@/components/ui";
import { GridTile } from "@/components/grid-tile";
import { GridSkeleton } from "@/components/skeleton";

type Filter = "all" | "uncategorized" | string;

export default function SavedScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const tile = (width - 2) / 3;
  const [filter, setFilter] = useState<Filter>("all");
  const [collections, setCollections] = useState<SaveCollection[]>([]);
  const [uncategorizedCount, setUncategorizedCount] = useState(0);
  const [items, setItems] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [newName, setNewName] = useState("");

  const loadMeta = useCallback(async () => {
    const data = await api.listCollections();
    setCollections(data.collections);
    setUncategorizedCount(data.uncategorizedCount);
  }, []);

  const loadPosts = useCallback(async (f: Filter) => {
    const opts =
      f === "all"
        ? undefined
        : f === "uncategorized"
          ? { collectionId: null }
          : { collectionId: f };
    setItems(await api.listSaved(opts));
  }, []);

  const refresh = useCallback(async () => {
    try {
      await loadMeta();
      await loadPosts(filter);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, loadMeta, loadPosts]);

  useEffect(() => {
    setLoading(true);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    void loadPosts(filter).catch(() => setItems([]));
  }, [filter, loadPosts]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Saved", headerShown: true }} />
      <View style={styles.createRow}>
        <Field
          value={newName}
          onChangeText={setNewName}
          placeholder="New collection"
          style={{ flex: 1 }}
        />
        <Button
          label="Add"
          size="sm"
          disabled={!newName.trim()}
          onPress={() => {
            const n = newName.trim();
            if (!n) return;
            void api.createCollection(n).then((c) => {
              setNewName("");
              setCollections((prev) => [c, ...prev]);
              setFilter(c.id);
            });
          }}
        />
      </View>
      <FlatList
        horizontal
        data={[
          { id: "all", name: "All", postsCount: -1 },
          { id: "uncategorized", name: "Uncategorized", postsCount: uncategorizedCount },
          ...collections,
        ]}
        keyExtractor={(c) => c.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => setFilter(item.id)}
            style={[styles.chip, filter === item.id && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                filter === item.id && styles.chipTextActive,
              ]}
            >
              {item.name}
              {item.postsCount >= 0 ? ` (${item.postsCount})` : ""}
            </Text>
          </Pressable>
        )}
      />
      {loading ? (
        <GridSkeleton />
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
                void refresh();
              }}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <Empty title="Nothing saved" subtitle="Bookmark posts to collect them here." />
          }
          renderItem={({ item }) => (
            <GridTile
              url={item.imageUrl}
              mediaType={item.mediaType}
              size={tile}
            />
          )}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    createRow: {
      flexDirection: "row",
      gap: 8,
      padding: space.md,
      backgroundColor: colors.surface,
      alignItems: "center",
    },
    filters: {
      gap: 8,
      paddingHorizontal: space.md,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.soft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    chipText: { fontSize: 13, fontWeight: "600", color: colors.muted },
    chipTextActive: { color: colors.accent },
  }),
);
