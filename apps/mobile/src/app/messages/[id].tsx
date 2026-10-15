import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import {
  CacheTTL,
  MsgKeys,
  cachePeek,
  cacheSet,
  ensureCacheHydrated,
} from "@/lib/query-cache";
import { getRealtimeSocket, onRealtime } from "@/lib/socket";
import type { ChatMessage, ConversationThread } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { Button, Empty, Field, Loading } from "@/components/ui";

const MAX_CACHED = 400;

function persistThread(thread: ConversationThread) {
  const messages =
    thread.messages.length > MAX_CACHED
      ? thread.messages.slice(thread.messages.length - MAX_CACHED)
      : thread.messages;
  cacheSet(
    MsgKeys.thread(thread.id),
    { ...thread, messages },
    CacheTTL.conversation,
  );
}

export default function ConversationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [thread, setThread] = useState<ConversationThread | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const listRef = useRef<FlatList>(null);
  const idRef = useRef(id);

  useEffect(() => {
    idRef.current = id;
  }, [id]);

  useEffect(() => {
    void (async () => {
      if (!id) return;
      await ensureCacheHydrated();
      const warm = cachePeek<ConversationThread>(MsgKeys.thread(id));
      if (warm) {
        setThread(warm);
        setLoading(false);
      } else {
        setThread(null);
        setLoading(true);
      }
      try {
        const data = await api.getConversation(id);
        setThread((prev) => {
          if (!prev || prev.id !== data.id) {
            persistThread(data);
            return data;
          }
          const serverIds = new Set(data.messages.map((m) => m.id));
          const oldest = data.messages[0]?.createdAt;
          const older = oldest
            ? prev.messages.filter(
                (m) =>
                  !serverIds.has(m.id) &&
                  new Date(m.createdAt).getTime() <
                    new Date(oldest).getTime(),
              )
            : [];
          const merged = { ...data, messages: [...older, ...data.messages] };
          persistThread(merged);
          return merged;
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    void getRealtimeSocket();

    const onNew = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        message?: ChatMessage;
      };
      if (!payload?.message || !payload.conversationId) return;
      if (payload.conversationId !== idRef.current) return;
      setThread((prev) => {
        if (!prev) return prev;
        if (prev.messages.some((m) => m.id === payload.message!.id)) return prev;
        const next = {
          ...prev,
          messages: [...prev.messages, payload.message!],
        };
        persistThread(next);
        return next;
      });
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: true }),
      );
    };

    const offNew = onRealtime("message:new", onNew);
    const offConnect = onRealtime("connect", () => {
      if (!idRef.current) return;
      void api.getConversation(idRef.current).then((data) => {
        setThread(data);
        persistThread(data);
      });
    });
    return () => {
      offNew();
      offConnect();
    };
  }, []);

  async function send() {
    const value = text.trim();
    if (!value || !id || busy) return;
    setBusy(true);
    setText("");
    try {
      const msg = await api.sendInConversation(id, value);
      setThread((prev) => {
        if (!prev) return prev;
        if (prev.messages.some((m) => m.id === msg.id)) return prev;
        const next = { ...prev, messages: [...prev.messages, msg] };
        persistThread(next);
        return next;
      });
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: true }),
      );
    } finally {
      setBusy(false);
    }
  }

  if (loading || !thread) return <Loading />;

  const title =
    thread.kind === "GROUP"
      ? thread.title || "Group"
      : thread.otherUser?.fullName ||
        thread.otherUser?.username ||
        "Chat";

  const canReply =
    thread.status === "ACCEPTED" ||
    (thread.status === "REQUESTED" && thread.isRequester);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={88}
    >
      <Stack.Screen options={{ title }} />
      <FlatList
        ref={listRef}
        data={thread.messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Empty title="Say hello" />}
        onContentSizeChange={() =>
          listRef.current?.scrollToEnd({ animated: false })
        }
        renderItem={({ item }: { item: ChatMessage }) => {
          const own = item.isOwn || item.senderId === user?.id;
          const media =
            item.mediaUrl &&
            (item.type === "IMAGE" || item.type === "GIF" || !item.type)
              ? mediaUrl(item.mediaUrl)
              : null;
          return (
            <View style={[styles.bubbleWrap, own && styles.bubbleWrapOwn]}>
              <View
                style={[
                  styles.bubble,
                  own ? styles.bubbleOwn : styles.bubblePeer,
                  media ? styles.bubbleMedia : null,
                ]}
              >
                {media ? (
                  <Image
                    source={{ uri: media }}
                    style={styles.media}
                    contentFit="cover"
                  />
                ) : null}
                {(item.type === "STORY_REPLY" || item.type === "STORY_SHARE") &&
                (item.sharedStory?.imageUrl || item.mediaUrl) ? (
                  <View style={styles.storyCard}>
                    <Image
                      source={{
                        uri: mediaUrl(
                          item.sharedStory?.imageUrl ?? item.mediaUrl!,
                        ),
                      }}
                      style={styles.storyThumb}
                      contentFit="cover"
                    />
                    <Text style={styles.storyBadge}>Story</Text>
                    <View style={styles.storyMeta}>
                      <Text style={styles.storyLabel}>
                        {item.type === "STORY_REPLY"
                          ? own
                            ? "You replied to their story"
                            : "Replied to your story"
                          : "Shared a story"}
                      </Text>
                    </View>
                  </View>
                ) : null}
                {item.text ? (
                  <Text
                    style={[
                      styles.bubbleText,
                      own &&
                        item.type !== "STORY_REPLY" &&
                        item.type !== "STORY_SHARE"
                        ? { color: "#fff" }
                        : null,
                    ]}
                  >
                    {item.text}
                  </Text>
                ) : !media && item.type ? (
                  <Text style={[styles.bubbleText, own && { color: "#fff" }]}>
                    {item.type === "POST_SHARE"
                      ? "Shared a post"
                      : item.type === "STORY_SHARE"
                        ? "Shared a story"
                        : item.type === "STORY_REPLY"
                          ? own
                            ? "You replied to their story"
                            : "Replied to your story"
                          : item.type === "VOICE"
                            ? "Voice message"
                            : ""}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        }}
      />
      {canReply ? (
        <View style={styles.composer}>
          <Field
            value={text}
            onChangeText={setText}
            placeholder="Message…"
            style={{ flex: 1, height: 44 }}
          />
          <Button
            label="Send"
            onPress={() => void send()}
            loading={busy}
            disabled={!text.trim()}
          />
        </View>
      ) : (
        <Text style={styles.requestHint}>
          Accept this request on web to reply, or wait for them to accept.
        </Text>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { padding: space.lg, paddingBottom: 12 },
  bubbleWrap: { marginBottom: 8, alignItems: "flex-start" },
  bubbleWrapOwn: { alignItems: "flex-end" },
  bubble: {
    maxWidth: "78%",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleOwn: { backgroundColor: colors.accent, borderBottomRightRadius: 4 },
  bubblePeer: { backgroundColor: colors.soft, borderBottomLeftRadius: 4 },
  bubbleMedia: { padding: 4, overflow: "hidden" },
  media: { width: 220, height: 220, borderRadius: 14 },
  storyCard: {
    width: 180,
    borderRadius: 12,
    overflow: "hidden",
    marginBottom: 6,
    backgroundColor: colors.soft,
  },
  storyThumb: { width: "100%", height: 200 },
  storyBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
    backgroundColor: "rgba(0,0,0,0.55)",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    textTransform: "uppercase",
  },
  storyMeta: { paddingHorizontal: 10, paddingVertical: 8 },
  storyLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.muted,
  },
  bubbleText: { fontSize: 15, color: colors.text, lineHeight: 20 },
  composer: {
    flexDirection: "row",
    gap: 8,
    padding: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
  },
  requestHint: {
    padding: space.lg,
    textAlign: "center",
    color: colors.muted,
    fontSize: 13,
  },
});
