import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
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
import { fonts, radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Avatar, Button, Empty, Field } from "@/components/ui";
import { RowSkeleton } from "@/components/skeleton";
import { toast } from "@/lib/toast";

type Tab = "inbox" | "requests";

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
            : message.type === "SNAP"
              ? "Sent a snap"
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
  const styles = useStyles();
  const { colors } = useTheme();
  const [tab, setTab] = useState<Tab>("inbox");
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [requests, setRequests] = useState<InboxThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupTitle, setGroupTitle] = useState("");
  const [groupMembers, setGroupMembers] = useState("");
  const [groupBusy, setGroupBusy] = useState(false);

  const loadInbox = useCallback(async (opts?: { silent?: boolean }) => {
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

  const loadRequests = useCallback(async () => {
    try {
      const rows = await api.listMessageRequests();
      setRequests(rows);
    } catch {
      setRequests([]);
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
      await Promise.all([loadInbox(), loadRequests()]);
    })();
  }, [loadInbox, loadRequests]);

  useEffect(() => {
    void getRealtimeSocket();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void loadInbox({ silent: true });
        void loadRequests();
      }, 200);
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
  }, [loadInbox, loadRequests]);

  const data = tab === "inbox" ? threads : requests;

  async function submitGroup() {
    const title = groupTitle.trim();
    const usernames = groupMembers
      .split(/[\s,]+/)
      .map((u) => u.replace(/^@/, "").trim())
      .filter(Boolean);
    if (!title || !usernames.length) {
      toast.error("Add a group name and at least one username.");
      return;
    }
    setGroupBusy(true);
    try {
      const thread = await api.createGroup(title, usernames);
      setGroupOpen(false);
      setGroupTitle("");
      setGroupMembers("");
      void loadInbox();
      router.push(`/messages/${thread.id}`);
    } catch {
      toast.error("Couldn’t create the group. Check usernames and try again.");
    } finally {
      setGroupBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: "Messages",
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => router.push("/snap")}
                hitSlop={10}
                accessibilityLabel="New snap"
              >
                <Ionicons name="camera-outline" size={23} color={colors.text} />
              </Pressable>
              <Pressable
                onPress={() => setGroupOpen(true)}
                hitSlop={10}
                style={{ marginRight: 4 }}
                accessibilityLabel="New group"
              >
                <Ionicons name="people-outline" size={22} color={colors.text} />
              </Pressable>
            </View>
          ),
        }}
      />
      <View style={styles.tabs}>
        <Pressable
          style={[styles.tab, tab === "inbox" && styles.tabActive]}
          onPress={() => setTab("inbox")}
        >
          <Text style={[styles.tabText, tab === "inbox" && styles.tabTextActive]}>
            Inbox
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tab, tab === "requests" && styles.tabActive]}
          onPress={() => setTab("requests")}
        >
          <Text
            style={[
              styles.tabText,
              tab === "requests" && styles.tabTextActive,
            ]}
          >
            Requests{requests.length > 0 ? ` (${requests.length})` : ""}
          </Text>
        </Pressable>
      </View>
      {loading ? (
        <RowSkeleton />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void Promise.all([loadInbox(), loadRequests()]);
              }}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <Empty
              title={tab === "inbox" ? "No messages yet" : "No requests"}
              subtitle={
                tab === "inbox"
                  ? "Start a conversation from someone’s profile."
                  : "Message requests from people you don’t follow appear here."
              }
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

      <Modal
        visible={groupOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setGroupOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setGroupOpen(false)}>
          <Pressable
            style={styles.modalSheet}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.modalTitle}>New group</Text>
            <Field
              value={groupTitle}
              onChangeText={setGroupTitle}
              placeholder="Group name"
              autoCapitalize="words"
            />
            <Field
              value={groupMembers}
              onChangeText={setGroupMembers}
              placeholder="Usernames, comma-separated"
              autoCapitalize="none"
              autoCorrect={false}
              style={{ marginTop: 10 }}
            />
            <View style={styles.modalActions}>
              <View style={{ flex: 1 }}>
                <Button
                  label="Cancel"
                  variant="ghost"
                  onPress={() => setGroupOpen(false)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label="Create"
                  onPress={() => void submitGroup()}
                  disabled={groupBusy}
                  loading={groupBusy}
                />
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    headerActions: { flexDirection: "row", alignItems: "center", gap: 18 },
    tabs: {
      flexDirection: "row",
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      backgroundColor: colors.bg,
      paddingHorizontal: space.lg,
    },
    tab: {
      paddingVertical: 14,
      paddingHorizontal: 4,
      marginRight: 20,
    },
    tabActive: {
      borderBottomWidth: 2,
      borderBottomColor: colors.accent,
    },
    tabText: {
      fontSize: 13,
      fontFamily: fonts.bodyMedium,
      fontWeight: "500",
      color: colors.muted,
    },
    tabTextActive: {
      color: colors.text,
      fontFamily: fonts.bodyBold,
      fontWeight: "700",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginHorizontal: space.sm,
      marginTop: 8,
      paddingHorizontal: space.lg,
      paddingVertical: 14,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    name: {
      fontSize: 15,
      fontFamily: fonts.bodySemi,
      fontWeight: "600",
      color: colors.text,
    },
    unread: { fontFamily: fonts.bodyBold, fontWeight: "800" },
    preview: {
      marginTop: 3,
      fontSize: 13,
      fontFamily: fonts.body,
      color: colors.muted,
      lineHeight: 18,
    },
    badge: {
      minWidth: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: colors.like,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 6,
    },
    badgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },
    modalBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: "flex-end",
    },
    modalSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      borderTopWidth: 2,
      borderTopColor: colors.accent,
      padding: space.lg,
      paddingBottom: space.xl,
      gap: 4,
    },
    modalTitle: {
      fontSize: 18,
      fontFamily: fonts.display,
      fontWeight: "700",
      color: colors.text,
      marginBottom: 12,
    },
    modalActions: {
      flexDirection: "row",
      gap: 10,
      marginTop: 16,
    },
  }),
);
