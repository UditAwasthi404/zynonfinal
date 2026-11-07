import { useMemo } from "react";
import {
  Dimensions,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import Animated, { FadeInDown } from "react-native-reanimated";
import type { PostItem } from "@zynon/shared";
import { colors } from "@/lib/theme";
import { PressableScale } from "@/components/ui/pressable-scale";

const GAP = 2;
const COLS = 3;
const SIZE = Math.floor((Dimensions.get("window").width - GAP * (COLS - 1)) / COLS);

export function PostsGrid({
  posts,
  emptyLabel,
}: {
  posts: PostItem[];
  emptyLabel: string;
}) {
  const cells = useMemo(() => posts, [posts]);

  if (cells.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>{emptyLabel}</Text>
      </View>
    );
  }

  return (
    <View style={styles.grid}>
      {cells.map((post, i) => (
        <Animated.View
          key={post.id}
          entering={FadeInDown.delay(Math.min(i, 12) * 30).springify()}
        >
          <PressableScale haptic="tap" style={styles.cell} scaleTo={0.97}>
            <Image
              source={{ uri: post.thumbUrl || post.mediumUrl || post.imageUrl }}
              style={styles.image}
              contentFit="cover"
              transition={180}
            />
            {post.isReel ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Reel</Text>
              </View>
            ) : null}
          </PressableScale>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: GAP,
  },
  cell: {
    width: SIZE,
    height: SIZE,
    backgroundColor: colors.surfaceSoft,
    overflow: "hidden",
  },
  image: { width: "100%", height: "100%" },
  badge: {
    position: "absolute",
    top: 6,
    right: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  empty: {
    paddingVertical: 48,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.muted,
    textAlign: "center",
  },
});
