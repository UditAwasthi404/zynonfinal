import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, Stack, useLocalSearchParams, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, ApiError } from "@/lib/api";
import { radius, space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Avatar, Button, Empty, Field, Loading } from "@/components/ui";
import { useAuth } from "@/providers/auth-provider";
import { toast } from "@/lib/toast";

type LiveDetail = Awaited<ReturnType<typeof api.getLive>>;

export default function LiveRoomScreen() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [live, setLive] = useState<LiveDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!id) return;
    const next = await api.getLive(id);
    setLive(next);
    return next;
  }, [id]);

  useEffect(() => {
    if (!id) return;
    void api
      .joinLive(id)
      .then(() => refresh())
      .catch((err) => {
        toast.error(err instanceof ApiError ? err.message : "This live isn’t available.");
        router.back();
      })
      .finally(() => setLoading(false));

    const t = setInterval(() => {
      void refresh().catch(() => undefined);
    }, 4000);
    return () => clearInterval(t);
  }, [id, refresh]);

  async function send() {
    if (!id || !text.trim() || busy) return;
    setBusy(true);
    try {
      await api.commentLive(id, text.trim());
      setText("");
      await refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Comment failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function end() {
    if (!id) return;
    try {
      await api.endLive(id);
      router.replace("/live" as unknown as Href);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn’t end the live. Try again.");
    }
  }

  if (loading || !live) return <Loading />;

  const isHost = live.hostId === user?.id;
  const ended = live.status !== "LIVE";

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Stack.Screen
        options={{
          title: live.title || "Live",
          headerShown: true,
        }}
      />
      <View style={styles.stage}>
        <View style={styles.stageInner}>
          <Ionicons name="videocam-outline" size={48} color="#ffffff66" />
          <Text style={styles.stageHint}>
            {ended
              ? "This live has ended"
              : "Media plane pending — chat is live"}
          </Text>
        </View>
        <View style={styles.topBar}>
          <Avatar
            uri={live.host.avatarUrl}
            name={live.host.username}
            size={32}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.host}>@{live.host.username}</Text>
            <Text style={styles.viewers}>{live.viewerCount} watching</Text>
          </View>
          <View style={styles.livePill}>
            <Text style={styles.livePillText}>{ended ? "ENDED" : "LIVE"}</Text>
          </View>
        </View>
      </View>

      <FlatList
        data={[...live.comments].reverse()}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.comments}
        ListEmptyComponent={
          <Empty title="No comments yet" subtitle="Say hello." />
        }
        renderItem={({ item }) => (
          <View style={styles.comment}>
            <Text style={styles.commentText}>{item.text}</Text>
          </View>
        )}
      />

      {!ended ? (
        <View style={styles.composer}>
          <Field
            value={text}
            onChangeText={setText}
            placeholder="Comment…"
            style={{ flex: 1 }}
          />
          <Button
            label="Send"
            size="sm"
            onPress={() => void send()}
            loading={busy}
            disabled={!text.trim()}
          />
          {isHost ? (
            <Button
              label="End"
              size="sm"
              variant="danger"
              onPress={() => void end()}
            />
          ) : null}
        </View>
      ) : (
        <View style={styles.composer}>
          <Button
            label="Back to lobby"
            onPress={() => router.replace("/live" as unknown as Href)}
          />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    stage: {
      height: 220,
      backgroundColor: "#111",
      justifyContent: "flex-end",
    },
    stageInner: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    stageHint: { color: "#ffffff88", fontSize: 13, textAlign: "center" },
    topBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      padding: space.md,
      backgroundColor: "rgba(0,0,0,0.35)",
    },
    host: { color: "#fff", fontWeight: "700" },
    viewers: { color: "#ffffffaa", fontSize: 11 },
    livePill: {
      backgroundColor: colors.accent,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.pill,
    },
    livePillText: { color: "#fff", fontSize: 10, fontWeight: "800" },
    comments: { padding: space.lg, paddingBottom: 8, flexGrow: 1 },
    comment: {
      backgroundColor: colors.soft,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.md,
      marginBottom: 8,
      alignSelf: "flex-start",
      maxWidth: "90%",
    },
    commentText: { color: colors.text, fontSize: 14 },
    composer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      padding: space.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
  }),
);
