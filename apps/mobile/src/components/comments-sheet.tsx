import { useEffect, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import type { CommentItem } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Button, Empty, Field, Loading } from "./ui";

function countTree(list: CommentItem[]): number {
  return list.reduce((n, c) => n + 1 + countTree(c.replies ?? []), 0);
}

function insertReply(
  list: CommentItem[],
  parentId: string,
  created: CommentItem,
): CommentItem[] {
  return list.map((c) => {
    if (c.id === parentId) {
      return { ...c, replies: [...(c.replies ?? []), created] };
    }
    if (c.replies?.length) {
      return { ...c, replies: insertReply(c.replies, parentId, created) };
    }
    return c;
  });
}

function removeFromTree(list: CommentItem[], commentId: string): CommentItem[] {
  return list
    .filter((c) => c.id !== commentId)
    .map((c) =>
      c.replies?.length
        ? { ...c, replies: removeFromTree(c.replies, commentId) }
        : c,
    );
}

function flattenComments(
  list: CommentItem[],
  depth = 0,
): Array<{ comment: CommentItem; depth: number }> {
  const out: Array<{ comment: CommentItem; depth: number }> = [];
  for (const c of list) {
    out.push({ comment: c, depth });
    if (c.replies?.length) {
      out.push(...flattenComments(c.replies, depth + 1));
    }
  }
  return out;
}

export function CommentsSheet({
  postId,
  visible,
  onClose,
  onCountChange,
}: {
  postId: string;
  visible: boolean;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}) {
  const [items, setItems] = useState<CommentItem[]>([]);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    setReplyTo(null);
    setText("");
    setError(null);
    void api
      .listComments(postId)
      .then((list) => {
        setItems(list);
        onCountChange?.(countTree(list));
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, postId]);

  async function send() {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    try {
      const created = await api.createComment(postId, value, replyTo?.id);
      const next = replyTo
        ? insertReply(items, replyTo.id, created)
        : [...items, created];
      setItems(next);
      setText("");
      setReplyTo(null);
      onCountChange?.(countTree(next));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not post");
    } finally {
      setBusy(false);
    }
  }

  async function remove(comment: CommentItem) {
    try {
      await api.deleteComment(postId, comment.id);
      const next = removeFromTree(items, comment.id);
      setItems(next);
      onCountChange?.(countTree(next));
      if (replyTo?.id === comment.id) setReplyTo(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete");
    }
  }

  const flat = flattenComments(items);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <Text style={styles.title}>Comments</Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
        {loading ? (
          <Loading />
        ) : (
          <FlatList
            data={flat}
            keyExtractor={(row) => row.comment.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Empty title="No comments yet" />}
            renderItem={({ item }) => (
              <View
                style={[
                  styles.row,
                  { marginLeft: Math.min(item.depth, 4) * 14 },
                ]}
              >
                <Avatar
                  uri={item.comment.author.avatarUrl}
                  name={
                    item.comment.author.fullName || item.comment.author.username
                  }
                  size={32}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.user}>
                    {item.comment.author.username}{" "}
                    <Text style={styles.body}>{item.comment.text}</Text>
                  </Text>
                  <View style={styles.meta}>
                    {item.depth < 7 ? (
                      <Pressable onPress={() => setReplyTo(item.comment)}>
                        <Text style={styles.metaBtn}>Reply</Text>
                      </Pressable>
                    ) : null}
                    {item.comment.isOwn ? (
                      <Pressable onPress={() => void remove(item.comment)}>
                        <Text style={[styles.metaBtn, styles.danger]}>
                          Delete
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </View>
            )}
          />
        )}
        <View style={styles.composer}>
          {replyTo ? (
            <View style={styles.replyBar}>
              <Text style={styles.replyText}>
                Replying to @{replyTo.author.username}
              </Text>
              <Pressable onPress={() => setReplyTo(null)}>
                <Text style={styles.close}>Cancel</Text>
              </Pressable>
            </View>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.composerRow}>
            <Field
              value={text}
              onChangeText={setText}
              placeholder={
                replyTo
                  ? `Reply to @${replyTo.author.username}…`
                  : "Add a comment…"
              }
              style={{ flex: 1, height: 44 }}
            />
            <Button
              label="Post"
              onPress={() => void send()}
              loading={busy}
              disabled={!text.trim()}
            />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { fontSize: 17, fontWeight: "600", color: colors.text },
  close: { color: colors.accent, fontWeight: "600", fontSize: 15 },
  list: { padding: space.lg, paddingBottom: 24 },
  row: { flexDirection: "row", gap: 10, marginBottom: 16 },
  user: { fontWeight: "600", fontSize: 13, color: colors.text },
  body: { fontWeight: "400", fontSize: 14, color: colors.text, lineHeight: 20 },
  meta: { flexDirection: "row", gap: 14, marginTop: 6 },
  metaBtn: { fontSize: 12, fontWeight: "600", color: colors.muted },
  danger: { color: colors.danger },
  composer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    padding: space.lg,
    gap: 8,
  },
  composerRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  replyBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  replyText: { fontSize: 12, color: colors.muted },
  error: { color: colors.danger, fontSize: 13 },
});
