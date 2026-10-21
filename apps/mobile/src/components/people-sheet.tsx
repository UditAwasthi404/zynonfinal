import { useEffect, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError } from "@/lib/api";
import type { ChatUser } from "@/lib/types";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Avatar } from "./ui";

type Person = ChatUser & { likedAt?: string; viewedAt?: string };

export function PeopleSheet({
  visible,
  title,
  onClose,
  load,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  load: () => Promise<{ items: Person[] }>;
}) {
  const styles = useStyles();
  const [items, setItems] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setItems(null);
    setError(null);
    void load()
      .then((page) => setItems(page.items))
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "Could not load");
        setItems([]);
      });
  }, [visible, load]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={12}>
            <Text style={styles.close}>Done</Text>
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {items === null ? (
          <Text style={styles.muted}>Loading…</Text>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(u) => u.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <Text style={styles.muted}>Nobody yet</Text>
            }
            renderItem={({ item: u }) => (
              <Link href={`/user/${u.username}`} asChild>
                <Pressable style={styles.row} onPress={onClose}>
                  <Avatar uri={u.avatarUrl} name={u.username} size={40} />
                  <View style={styles.meta}>
                    <Text style={styles.username}>{u.username}</Text>
                    {u.fullName ? (
                      <Text style={styles.name}>{u.fullName}</Text>
                    ) : null}
                  </View>
                </Pressable>
              </Link>
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: space.md,
      paddingVertical: space.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    title: { fontSize: 17, fontWeight: "700", color: colors.text },
    close: { color: colors.accent, fontWeight: "600", fontSize: 16 },
    list: { padding: space.md, gap: 4 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 10,
    },
    meta: { flex: 1 },
    username: { fontWeight: "600", color: colors.text },
    name: { color: colors.muted, fontSize: 13, marginTop: 1 },
    muted: {
      textAlign: "center",
      color: colors.muted,
      marginTop: 40,
      paddingHorizontal: space.md,
    },
    error: {
      color: colors.danger,
      textAlign: "center",
      marginTop: 12,
      paddingHorizontal: space.md,
    },
  }),
);
