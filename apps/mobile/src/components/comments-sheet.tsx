import { useEffect, useRef, useState } from "react";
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
import {
  cachePeek,
  cacheSet,
  cachedQuery,
} from "@/lib/query-cache";
import type { CommentItem } from "@/lib/types";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { useAuth } from "@/providers/auth-provider";
import { Avatar, Button, Empty, Loading } from "./ui";
import { MentionField } from "./mention-field";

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

function replaceTemp(
  list: CommentItem[],
  tempId: string,
  real: CommentItem,
): CommentItem[] {
  return list.map((c) => {
    if (c.id === tempId) return { ...real, replies: c.replies ?? [] };
    if (c.replies?.length) {
      return { ...c, replies: replaceTemp(c.replies, tempId, real) };
    }
    return c;
  });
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

function keyFor(postId: string) {
  return `comments:${postId}`;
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
  const styles = useStyles();
  const { user } = useAuth();
  const [items, setItems] = useState<CommentItem[]>(
    () => cachePeek<CommentItem[]>(keyFor(postId)) ?? [],
  );
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<CommentItem | null>(null);
  const [loading, setLoading] = useState(
    () => cachePeek<CommentItem[]>(keyFor(postId)) === undefined,
  );
  const [error, setError] = useState<string | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (!visible) return;
    const key = keyFor(postId);
    const warm = cachePeek<CommentItem[]>(key);
    if (warm) {
      setItems(warm);
      setLoading(false);
      onCountChange?.(countTree(warm));
    } else {
      setLoading(true);
    }
    setReplyTo(null);
    setText("");
    setError(null);
    void cachedQuery(key, () => api.listComments(postId), 60_000)
      .then((list) => {
        setItems(list);
        onCountChange?.(countTree(list));
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, postId]);

  function persist(next: CommentItem[]) {
    cacheSet(keyFor(postId), next, 60_000);
    onCountChange?.(countTree(next));
  }

  async function send() {
    const value = text.trim();
    if (!value || sending.current || !user) return;
    sending.current = true;
    setError(null);

    const tempId = `tmp-${Date.now()}`;
    const optimistic: CommentItem = {
      id: tempId,
      text: value,
      createdAt: new Date().toISOString(),
      parentId: replyTo?.id ?? null,
      author: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
      },
      isOwn: true,
      replies: [],
    };
    const parentId = replyTo?.id;
    const next = parentId
      ? insertReply(items, parentId, optimistic)
      : [...items, optimistic];
    setItems(next);
    persist(next);
    setText("");
    setReplyTo(null);

    try {
      const created = await api.createComment(postId, value, parentId);
      setItems((prev) => {
        const replaced = replaceTemp(prev, tempId, created);
        persist(replaced);
        return replaced;
      });
    } catch (err) {
      setItems((prev) => {
        const rolled = removeFromTree(prev, tempId);
        persist(rolled);
        return rolled;
      });
      setError(err instanceof ApiError ? err.message : "Could not post");
    } finally {
      sending.current = false;
    }
  }

  async function remove(comment: CommentItem) {
    const snapshot = items;
    const next = removeFromTree(items, comment.id);
    setItems(next);
    persist(next);
    if (replyTo?.id === comment.id) setReplyTo(null);
    try {
      await api.deleteComment(postId, comment.id);
    } catch (err) {
      setItems(snapshot);
      persist(snapshot);
      setError(err instanceof ApiError ? err.message : "Could not delete");
    }
  }

  function patchLike(
    list: CommentItem[],
    commentId: string,
    liked: boolean,
    likesCount: number,
  ): CommentItem[] {
    return list.map((c) => {
      if (c.id === commentId) {
        return { ...c, likedByViewer: liked, likesCount };
      }
      if (c.replies?.length) {
        return {
          ...c,
          replies: patchLike(c.replies, commentId, liked, likesCount),
        };
      }
      return c;
    });
  }

  async function toggleLike(comment: CommentItem) {
    const liked = Boolean(comment.likedByViewer);
    const prevCount = comment.likesCount ?? 0;
    const optimistic = liked ? prevCount - 1 : prevCount + 1;
    setItems((prev) => {
      const next = patchLike(prev, comment.id, !liked, Math.max(0, optimistic));
      persist(next);
      return next;
    });
    try {
      const res = liked
        ? await api.unlikeComment(postId, comment.id)
        : await api.likeComment(postId, comment.id);
      setItems((prev) => {
        const next = patchLike(prev, comment.id, res.liked, res.likesCount);
        persist(next);
        return next;
      });
    } catch {
      setItems((prev) => {
        const next = patchLike(prev, comment.id, liked, prevCount);
        persist(next);
        return next;
      });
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
        {loading && items.length === 0 ? (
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
                    <Pressable
                      onPress={() => void toggleLike(item.comment)}
                    >
                      <Text
                        style={[
                          styles.metaBtn,
                          item.comment.likedByViewer && styles.liked,
                        ]}
                      >
                        {item.comment.likedByViewer ? "Liked" : "Like"}
                        {typeof item.comment.likesCount === "number" &&
                        item.comment.likesCount > 0
                          ? ` · ${item.comment.likesCount}`
                          : ""}
                      </Text>
                    </Pressable>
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
            <MentionField
              value={text}
              onChangeText={setText}
              placeholder={
                replyTo
                  ? `Reply to @${replyTo.author.username}…`
                  : "Add a comment… (@ to tag)"
              }
              style={{ flex: 1 }}
            />
            <Button
              label="Post"
              onPress={() => void send()}
              disabled={!text.trim() || !user}
            />
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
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
    liked: { color: colors.accent },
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
  }),
);
