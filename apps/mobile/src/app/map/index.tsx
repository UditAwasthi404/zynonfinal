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
import { Stack, router } from "expo-router";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Empty, Loading } from "@/components/ui";

type Place = {
  name: string;
  coverUrl: string;
  postId: string;
  count: number;
};

export default function MapScreen() {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const tile = (width - space.md * 2 - 8) / 2;
  const [places, setPlaces] = useState<Place[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api
      .mapPlaces()
      .then((r) => setPlaces(r.places))
      .catch(() => setPlaces([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Map", headerShown: true }} />
      <Text style={styles.hint}>
        Places from recent public posts. Location sharing stays consent-first —
        we only show labels people already put on posts.
      </Text>
      {loading ? (
        <Loading />
      ) : (
        <FlatList
          data={places}
          keyExtractor={(p) => p.name}
          numColumns={2}
          columnWrapperStyle={{ gap: 8 }}
          contentContainerStyle={{ gap: 8, paddingBottom: 40 }}
          ListEmptyComponent={
            <Empty
              title="No places yet"
              subtitle="Add a location when you post."
            />
          }
          renderItem={({ item }) => (
            <Pressable
              style={{ width: tile }}
              onPress={() =>
                router.push({
                  pathname: "/place/[name]",
                  params: { name: item.name },
                })
              }
            >
              <Image
                source={{ uri: mediaUrl(item.coverUrl) }}
                style={{ width: tile, height: tile, borderRadius: 8 }}
              />
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.count}>{item.count} posts</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg, padding: space.md },
    hint: { color: colors.muted, marginBottom: 16, lineHeight: 20 },
    name: { color: colors.text, fontWeight: "600", marginTop: 6 },
    count: { color: colors.muted, fontSize: 12 },
  }),
);
