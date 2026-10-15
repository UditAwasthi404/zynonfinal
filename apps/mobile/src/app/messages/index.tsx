import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, Stack } from "expo-router";
import { api } from "@/lib/api";
import { getRealtimeSocket, onRealtime } from "@/lib/socket";
import type { InboxThread } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Empty, Loading } from "@/components/ui";

export default function MessagesInboxScreen() {
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setThreads(await api.listInbox());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void getRealtimeSocket();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void load(), 200);
    };
    const offInbox = onRealtime("inbox:updated", schedule);
    const offNew = onRealtime("message:new", schedule);
    return () => {
      offInbox();
      offNew();
      if (timer) clearTimeout(timer);
    };
  }, [load]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Messages" }} />
      {loading ? (
        <Loading />
      ) : (
        <FlatList
          data={threads}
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
              title="No messages yet"
              subtitle="Start a conversation from someone’s profile."
            />
          }
          renderItem={({ item }) => {
            const isGroup = item.kind === "GROUP";
            const name = isGroup
              ? item.title || "Group"
              : item.otherUser?.fullName ||
                item.otherUser?.username ||
                "Chat";
            const avatar = isGroup
              ? item.members?.[0]?.avatarUrl
              : item.otherUser?.avatarUrl;
            return (
              <Pressable
                style={styles.row}
                onPress={() => router.push(`/messages/${item.id}`)}
              >
                <Avatar uri={avatar} name={name} size={48} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, item.unread && styles.unread]}>
                    {name}
                  </Text>
                  <Text style={styles.preview} numberOfLines={1}>
                    {item.lastMessage
                      ? `${item.lastMessage.isOwn ? "You: " : ""}${item.lastMessage.text}`
                      : "No messages yet"}
                  </Text>
                </View>
                {item.unreadCount > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {item.unreadCount > 99 ? "99+" : item.unreadCount}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: space.lg,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  name: { fontSize: 15, fontWeight: "500", color: colors.text },
  unread: { fontWeight: "700" },
  preview: { marginTop: 2, fontSize: 13, color: colors.muted },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },
});
