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
import { api } from "@/lib/api";
import type { CommentItem } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Button, Empty, Field, Loading } from "./ui";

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
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    void api
      .listComments(postId)
      .then((list) => {
        setItems(list);
        onCountChange?.(countComments(list));
      })
      .finally(() => setLoading(false));
    // intentionally omit onCountChange to avoid reload loops
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, postId]);

  async function send() {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      const created = await api.createComment(postId, value);
      const next = [created, ...items];
      setItems(next);
      setText("");
      onCountChange?.(countComments(next));
    } finally {
      setBusy(false);
    }
  }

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
            data={items}
            keyExtractor={(c) => c.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Empty title="No comments yet" />}
            renderItem={({ item }) => (
              <View style={styles.row}>
                <Avatar
                  uri={item.author.avatarUrl}
                  name={item.author.fullName || item.author.username}
                  size={36}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.user}>{item.author.username}</Text>
                  <Text style={styles.body}>{item.text}</Text>
                  {item.replies?.map((r) => (
                    <View key={r.id} style={styles.reply}>
                      <Text style={styles.user}>{r.author.username}</Text>
                      <Text style={styles.body}>{r.text}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          />
        )}
        <View style={styles.composer}>
          <Field
            value={text}
            onChangeText={setText}
            placeholder="Add a comment…"
            style={{ flex: 1, height: 44 }}
          />
          <Button
            label="Post"
            onPress={() => void send()}
            loading={busy}
            disabled={!text.trim()}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function countComments(list: CommentItem[]) {
  return list.reduce((n, c) => n + 1 + (c.replies?.length ?? 0), 0);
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
  body: { marginTop: 2, fontSize: 14, color: colors.text, lineHeight: 20 },
  reply: {
    marginTop: 8,
    marginLeft: 8,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
  },
  composer: {
    flexDirection: "row",
    gap: 8,
    padding: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
  },
});
