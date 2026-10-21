import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import {
  Animated,
  Dimensions,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "@/providers/theme-provider";

const { width: SCREEN_W } = Dimensions.get("window");

/** One shared pulse per skeleton group so blocks breathe in sync. */
const PulseCtx = createContext<Animated.Value | null>(null);

function usePulse() {
  const v = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v;
}

export function SkeletonGroup({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const pulse = usePulse();
  return (
    <PulseCtx.Provider value={pulse}>
      <View
        style={style}
        accessibilityRole="progressbar"
        accessibilityLabel="Loading"
      >
        {children}
      </View>
    </PulseCtx.Provider>
  );
}

export function Bone({
  w = "100%",
  h,
  r = 6,
  style,
}: {
  w?: DimensionValue;
  h: DimensionValue;
  r?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  // Outside a SkeletonGroup the bone is static (no per-bone animation loop).
  const pulse = useContext(PulseCtx) ?? 0.7;
  return (
    <Animated.View
      style={[
        { width: w, height: h, borderRadius: r, backgroundColor: colors.soft, opacity: pulse },
        style,
      ]}
    />
  );
}

/** Home feed placeholder: header row, 4:5 media, action + caption lines. */
export function FeedSkeleton({ count = 2 }: { count?: number }) {
  return (
    <SkeletonGroup>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.post}>
          <View style={styles.row}>
            <Bone w={32} h={32} r={16} />
            <Bone w={120} h={12} />
          </View>
          <Bone w={SCREEN_W} h={SCREEN_W * 1.25} r={0} />
          <View style={styles.lines}>
            <Bone w={110} h={12} />
            <Bone w="75%" h={12} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** 3-column square grid placeholder (profile, explore, tags, saved). */
export function GridSkeleton({ count = 12 }: { count?: number }) {
  const tile = (SCREEN_W - 2) / 3;
  return (
    <SkeletonGroup style={styles.grid}>
      {Array.from({ length: count }, (_, i) => (
        <Bone key={i} w={tile} h={tile} r={0} style={{ margin: 0.5 }} />
      ))}
    </SkeletonGroup>
  );
}

/** Avatar + two lines (notifications, people lists, inbox). */
export function RowSkeleton({ count = 8 }: { count?: number }) {
  return (
    <SkeletonGroup>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.row, styles.rowPad]}>
          <Bone w={44} h={44} r={22} />
          <View style={{ flex: 1, gap: 8 }}>
            <Bone w="70%" h={12} />
            <Bone w="40%" h={10} />
          </View>
        </View>
      ))}
    </SkeletonGroup>
  );
}

/** Profile header + grid. */
export function ProfileSkeleton() {
  const { colors } = useTheme();
  return (
    <SkeletonGroup style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.row, { padding: 16, gap: 24 }]}>
        <Bone w={84} h={84} r={42} />
        <View style={{ flex: 1, flexDirection: "row", justifyContent: "space-around" }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ alignItems: "center", gap: 6 }}>
              <Bone w={28} h={14} />
              <Bone w={52} h={10} />
            </View>
          ))}
        </View>
      </View>
      <View style={{ paddingHorizontal: 16, gap: 8, marginBottom: 16 }}>
        <Bone w={140} h={12} />
        <Bone w="80%" h={10} />
        <Bone w="100%" h={34} r={8} style={{ marginTop: 8 }} />
      </View>
      <GridSkeleton count={9} />
    </SkeletonGroup>
  );
}

/** Full-bleed dark placeholder for the Reels tab. */
export function ReelSkeleton() {
  return (
    <SkeletonGroup style={styles.reel}>
      <View style={styles.reelMeta}>
        <View style={styles.row}>
          <Bone w={36} h={36} r={18} style={styles.dark} />
          <Bone w={110} h={12} style={styles.dark} />
        </View>
        <Bone w="70%" h={12} style={styles.dark} />
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  post: { marginBottom: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  rowPad: { paddingHorizontal: 16, paddingVertical: 10 },
  lines: { padding: 12, gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  reel: { flex: 1, backgroundColor: "#000", justifyContent: "flex-end" },
  reelMeta: { padding: 16, paddingBottom: 32, gap: 8 },
  dark: { backgroundColor: "#2a2a2a" },
});
