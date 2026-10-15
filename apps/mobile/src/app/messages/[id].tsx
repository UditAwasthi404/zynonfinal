import { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { api } from "@/lib/api";
import { getRealtimeSocket, onRealtime } from "@/lib/socket";
import type { ChatMessage, ConversationThread } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { Button, Empty, Field, Loading } from "@/components/ui";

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

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setThread(await api.getConversation(id));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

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
        return {
          ...prev,
          messages: [...prev.messages, payload.message!],
        };
      });
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: true }),
      );
    };

    const offNew = onRealtime("message:new", onNew);
    const offConnect = onRealtime("connect", () => void load());
    return () => {
      offNew();
      offConnect();
    };
  }, [load]);

  async function send() {
    const value = text.trim();
    if (!value || !id || busy) return;
    setBusy(true);
    setText("");
    try {
      const msg = await api.sendInConversation(id, value);
      setThread((prev) =>
        prev
          ? prev.messages.some((m) => m.id === msg.id)
            ? prev
            : { ...prev, messages: [...prev.messages, msg] }
          : prev,
      );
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
          return (
            <View style={[styles.bubbleWrap, own && styles.bubbleWrapOwn]}>
              <View
                style={[
                  styles.bubble,
                  own ? styles.bubbleOwn : styles.bubblePeer,
                ]}
              >
                <Text style={[styles.bubbleText, own && { color: "#fff" }]}>
                  {item.text ||
                    (item.type === "POST_SHARE"
                      ? "Shared a post"
                      : item.type === "GIF"
                        ? "GIF"
                        : item.type === "VOICE"
                          ? "Voice message"
                          : "")}
                </Text>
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
