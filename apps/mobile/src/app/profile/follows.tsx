import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Redirect, router, Stack, useLocalSearchParams } from "expo-router";
import type { ProfileListUser } from "@zynon/shared";
import { ApiError, api } from "@/lib/api";
import { colors } from "@/lib/theme";
import { haptics } from "@/lib/haptics";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { PressableScale } from "@/components/ui/pressable-scale";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function FollowsScreen() {
  const insets = useSafeAreaInsets();
  const { user, loading: authLoading } = useAuth();
  const params = useLocalSearchParams<{ username?: string; mode?: string }>();
  const username = String(params.username ?? "");
  const mode = params.mode === "following" ? "following" : "followers";
  const [rows, setRows] = useState<ProfileListUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!username) return;
    setLoading(true);
    setError(null);
    try {
      const list =
        mode === "following"
          ? await api.listFollowing(username)
          : await api.listFollowers(username);
      setRows(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load list");
    } finally {
      setLoading(false);
    }
  }, [username, mode]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!authLoading && !user) return <Redirect href="/login" />;

  async function toggle(row: ProfileListUser) {
    if (row.isOwnProfile) return;
    void haptics.heavy();
    setRows((prev) =>
      prev.map((r) =>
        r.id === row.id ? { ...r, isFollowing: !r.isFollowing } : r,
      ),
    );
    try {
      if (row.isFollowing) await api.unfollow(row.username);
      else await api.follow(row.username);
      void haptics.success();
    } catch {
      setRows((prev) =>
        prev.map((r) =>
          r.id === row.id ? { ...r, isFollowing: row.isFollowing } : r,
        ),
      );
      void haptics.warn();
    }
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.root, { paddingTop: Math.max(insets.top, 8) }]}>
        <View style={styles.bar}>
          <PressableScale haptic="tap" onPress={() => router.back()} style={styles.back}>
            <Text style={styles.backText}>Back</Text>
          </PressableScale>
          <Text style={styles.title}>{mode === "following" ? "Following" : "Followers"}</Text>
          <View style={{ width: 56 }} />
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : (
          <FlatList
            data={rows}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            ListEmptyComponent={
              <Text style={styles.empty}>No one here yet</Text>
            }
            renderItem={({ item }) => (
              <View style={styles.row}>
                <PressableScale
                  haptic="select"
                  style={styles.identity}
                  onPress={() => router.push(`/u/${item.username}`)}
                >
                  <Avatar uri={item.avatarUrl} name={item.fullName || item.username} size="sm" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.username}>@{item.username}</Text>
                    {item.fullName ? (
                      <Text style={styles.name} numberOfLines={1}>
                        {item.fullName}
                      </Text>
                    ) : null}
                  </View>
                </PressableScale>
                {!item.isOwnProfile ? (
                  <PressableScale
                    haptic="heavy"
                    style={[styles.followBtn, item.isFollowing && styles.followingBtn]}
                    onPress={() => void toggle(item)}
                  >
                    <Text
                      style={[
                        styles.followLabel,
                        item.isFollowing && styles.followingLabel,
                      ]}
                    >
                      {item.isFollowing ? "Following" : "Follow"}
                    </Text>
                  </PressableScale>
                ) : null}
              </View>
            )}
          />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingBottom: 10,
  },
  back: { padding: 8, minWidth: 56 },
  backText: { fontWeight: "600", color: colors.accentText },
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  error: { color: colors.danger, fontWeight: "600" },
  list: { paddingHorizontal: 16, paddingBottom: 40 },
  sep: { height: 1, backgroundColor: colors.border },
  empty: { textAlign: "center", color: colors.muted, marginTop: 40, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  identity: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  username: { fontWeight: "700", color: colors.text, fontSize: 14 },
  name: { color: colors.muted, fontSize: 12, marginTop: 1 },
  followBtn: {
    backgroundColor: colors.text,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  followingBtn: {
    backgroundColor: colors.surfaceSoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
  followLabel: { color: colors.bg, fontWeight: "700", fontSize: 13 },
  followingLabel: { color: colors.text },
});
