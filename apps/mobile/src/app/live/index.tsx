import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { router, Stack, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, ApiError } from "@/lib/api";
import { radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Avatar, Button, Empty, Field, Loading } from "@/components/ui";
import { useAuth } from "@/providers/auth-provider";
import { toast } from "@/lib/toast";

type LiveRow = Awaited<ReturnType<typeof api.listLive>>[number];

export default function LiveLobbyScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const [lives, setLives] = useState<LiveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [title, setTitle] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [practice, setPractice] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setLives(await api.listLive());
    } catch {
      setLives([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function start() {
    if (busy) return;
    setBusy(true);
    try {
      const live = await api.goLive({
        title: title.trim() || undefined,
        isPrivate: practice || isPrivate,
        practice,
      });
      router.push(`/live/${live.id}` as unknown as Href);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn’t go live. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Live", headerShown: true }} />
      <View style={styles.hostCard}>
        <Text style={styles.hostTitle}>Go live</Text>
        <Text style={styles.hostSub}>
          Session + comments now. Camera SFU media comes next.
        </Text>
        <Field
          value={title}
          onChangeText={setTitle}
          placeholder="Title (optional)"
          style={{ marginTop: 10 }}
        />
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Followers only</Text>
          <Switch
            value={isPrivate}
            onValueChange={setIsPrivate}
            trackColor={{ false: colors.soft, true: colors.accent }}
            thumbColor={colors.white}
          />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Practice mode</Text>
          <Switch
            value={practice}
            onValueChange={setPractice}
            trackColor={{ false: colors.soft, true: colors.accent }}
            thumbColor={colors.white}
          />
        </View>
        <Button
          label={busy ? "Starting…" : practice ? "Start practice" : "Start live"}
          onPress={() => void start()}
          loading={busy}
        />
        <Button
          label="Schedule in 1h"
          variant="secondary"
          size="sm"
          onPress={() => {
            void api
              .scheduleLive({
                title: title.trim() || undefined,
                startsAt: new Date(Date.now() + 3600_000).toISOString(),
              })
              .then(() => toast.success("Live scheduled for about an hour from now"))
              .catch((err) =>
                toast.error(err instanceof ApiError ? err.message : "Couldn’t schedule. Try again."),
              );
          }}
        />
      </View>

      <Text style={styles.section}>Live now</Text>
      {loading ? (
        <Loading />
      ) : (
        <FlatList
          data={lives}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <Empty
              title="Nobody is live"
              subtitle="Be the first — or pull to refresh."
            />
          }
          renderItem={({ item }) => (
            <Pressable
              style={styles.row}
              onPress={() =>
                router.push(`/live/${item.id}` as unknown as Href)
              }
            >
              <Avatar
                uri={item.host.avatarUrl}
                name={item.host.username}
                size={44}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>
                  @{item.host.username}
                  {item.host.id === user?.id ? " · you" : ""}
                </Text>
                <Text style={styles.meta}>
                  {item.title || "Live"} · {item.viewerCount} watching
                </Text>
              </View>
              <View style={styles.livePill}>
                <Ionicons name="radio" size={12} color="#fff" />
                <Text style={styles.livePillText}>LIVE</Text>
              </View>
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
    hostCard: {
      margin: space.lg,
      padding: space.lg,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      gap: 10,
    },
    hostTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
    hostSub: { fontSize: 13, color: colors.muted, lineHeight: 18 },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    switchLabel: { fontSize: 14, color: colors.text, fontWeight: "500" },
    section: {
      paddingHorizontal: space.lg,
      marginBottom: 8,
      fontSize: 13,
      fontWeight: "700",
      color: colors.muted,
      letterSpacing: 0.3,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: space.lg,
      paddingVertical: 12,
      backgroundColor: colors.surface,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    name: { fontSize: 15, fontWeight: "700", color: colors.text },
    meta: { fontSize: 12, color: colors.muted, marginTop: 2 },
    livePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: colors.accent,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.pill,
    },
    livePillText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  }),
);
