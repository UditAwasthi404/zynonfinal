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
import { Stack, useLocalSearchParams, router } from "expo-router";
import { api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Empty } from "@/components/ui";
import { GridTile } from "@/components/grid-tile";
import { GridSkeleton } from "@/components/skeleton";

export default function PlaceScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { name } = useLocalSearchParams<{ name: string }>();
  const place = decodeURIComponent(name ?? "").trim();
  const { width } = useWindowDimensions();
  const tile = (width - 2) / 3;
  const [items, setItems] = useState<PostItem[]>([]);
  const [label, setLabel] = useState(place);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (opts?: { reset?: boolean }) => {
      if (!place) return;
      try {
        const page = await api.postsByPlace(place, {
          cursor: opts?.reset ? undefined : cursor ?? undefined,
        });
        setLabel(page.name);
        setItems((prev) =>
          opts?.reset ? page.items : [...prev, ...page.items],
        );
        setCursor(page.nextCursor);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [place, cursor],
  );

  useEffect(() => {
    setLoading(true);
    setItems([]);
    setCursor(null);
    void api
      .postsByPlace(place)
      .then((page) => {
        setLabel(page.name);
        setItems(page.items);
        setCursor(page.nextCursor);
      })
      .finally(() => setLoading(false));
  }, [place]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: label || "Place", headerShown: true }} />
      <Text style={styles.subtitle}>Posts at {label}</Text>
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
                void api.postsByPlace(place).then((page) => {
                  setLabel(page.name);
                  setItems(page.items);
                  setCursor(page.nextCursor);
                  setRefreshing(false);
                });
              }}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <Empty
              title="No posts here yet"
              subtitle="Tag this place when you share."
            />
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
    subtitle: {
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
      fontSize: 13,
      color: colors.muted,
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
  }),
);
