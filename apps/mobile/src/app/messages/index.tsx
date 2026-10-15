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
import {
  CacheTTL,
  MsgKeys,
  cachePeek,
  cacheSet,
  cachedQuery,
  ensureCacheHydrated,
} from "@/lib/query-cache";
import { getRealtimeSocket, onRealtime } from "@/lib/socket";
import type { ChatMessage, InboxThread } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Empty, Loading } from "@/components/ui";

function previewFor(m: InboxThread["lastMessage"]) {
  if (!m) return "No messages yet";
  return `${m.isOwn ? "You: " : ""}${m.text}`;
}

function patchFromMessage(
  threads: InboxThread[],
  conversationId: string,
  message: ChatMessage,
): InboxThread[] {
  const idx = threads.findIndex((t) => t.id === conversationId);
  if (idx < 0) return threads;
  const isOwn = Boolean(message.isOwn);
  const next: InboxThread = {
    ...threads[idx],
    lastMessage: {
      id: message.id,
      text:
        message.type === "STORY_REPLY"
          ? message.text?.trim()
            ? `Replied to your story: ${message.text.trim()}`
            : "Replied to your story"
          : message.type === "STORY_SHARE"
            ? message.text?.trim() || "Shared a story"
            : message.text?.trim() ||
              (message.type === "GIF"
                ? "GIF"
                : message.type === "IMAGE"
                  ? "Photo"
                  : message.type === "VOICE"
                    ? "Voice message"
                    : message.type === "POST_SHARE"
                      ? "Shared a post"
                      : "Message"),
      createdAt:
        typeof message.createdAt === "string"
          ? message.createdAt
          : new Date(message.createdAt).toISOString(),
      isOwn,
    },
    updatedAt:
      typeof message.createdAt === "string"
        ? message.createdAt
        : new Date(message.createdAt).toISOString(),
    unread: isOwn ? false : true,
    unreadCount: isOwn ? 0 : (threads[idx].unreadCount ?? 0) + 1,
  };
  return [next, ...threads.filter((_, i) => i !== idx)];
}

export default function MessagesInboxScreen() {
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    try {
      await ensureCacheHydrated();
      const rows = await cachedQuery(
        MsgKeys.inbox,
        () => api.listInbox(),
        CacheTTL.inbox,
      );
      setThreads(rows);
      cacheSet(MsgKeys.inbox, rows, CacheTTL.inbox);
    } finally {
      if (!opts?.silent) setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await ensureCacheHydrated();
      const warm = cachePeek<InboxThread[]>(MsgKeys.inbox);
      if (warm) {
        setThreads(warm);
        setLoading(false);
      }
      await load();
    })();
  }, [load]);

  useEffect(() => {
    void getRealtimeSocket();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void load({ silent: true }), 200);
    };
    const offInbox = onRealtime("inbox:updated", schedule);
    const offNew = onRealtime("message:new", (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        message?: ChatMessage;
      };
      if (!payload?.conversationId || !payload.message) {
        schedule();
        return;
      }
      setThreads((prev) => {
        const patched = patchFromMessage(
          prev,
          payload.conversationId!,
          payload.message!,
        );
        if (patched === prev) {
          schedule();
          return patched;
        }
        cacheSet(MsgKeys.inbox, patched, CacheTTL.inbox);
        return patched;
      });
    });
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
                    {previewFor(item.lastMessage)}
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
