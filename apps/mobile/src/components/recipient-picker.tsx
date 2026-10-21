import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/lib/api";
import type { InboxThread } from "@/lib/types";
import { radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { useAuth } from "@/providers/auth-provider";
import { haptics } from "@/lib/haptics";
import { Avatar, Button, Field } from "./ui";

export type Recipient = {
  key: string;
  title: string;
  subtitle: string | null;
  avatarUrl: string | null;
  /** Existing chat, when there is one. */
  conversationId?: string;
  /** Set for people; missing for group chats. */
  username?: string;
};

function threadToRecipient(t: InboxThread): Recipient | null {
  if (t.kind === "GROUP") {
    return {
      key: `c:${t.id}`,
      title: t.title || "Group",
      subtitle: `${t.members?.length ?? 0} members`,
      avatarUrl: t.members?.[0]?.avatarUrl ?? null,
      conversationId: t.id,
    };
  }
  if (!t.otherUser) return null;
  return {
    key: `u:${t.otherUser.username}`,
    title: t.otherUser.fullName || t.otherUser.username,
    subtitle: t.otherUser.username,
    avatarUrl: t.otherUser.avatarUrl,
    conversationId: t.id,
    username: t.otherUser.username,
  };
}

/**
 * Full-screen multi-select of recent chats plus people search.
 * `peopleOnly` hides group chats (snaps go to people).
 */
type PickerProps = {
  title: string;
  actionLabel: string;
  peopleOnly?: boolean;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (recipients: Recipient[]) => void;
};

export function RecipientPicker({
  visible,
  ...props
}: PickerProps & { visible: boolean }) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={props.onClose}
    >
      {/* Mounted per open, so selection and search start fresh each time. */}
      {visible ? <PickerBody {...props} /> : null}
    </Modal>
  );
}

function PickerBody({
  title,
  actionLabel,
  peopleOnly = false,
  busy = false,
  onClose,
  onSubmit,
}: PickerProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const [recent, setRecent] = useState<Recipient[] | null>(null);
  const [found, setFound] = useState<{ q: string; items: Recipient[] } | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Map<string, Recipient>>(new Map());

  const q = query.trim().replace(/^@/, "");
  const searching = q.length >= 2 && found?.q !== q;

  useEffect(() => {
    void api
      .listInbox()
      .then((rows) =>
        setRecent(
          rows
            .map(threadToRecipient)
            .filter((r): r is Recipient => r !== null)
            .filter((r) => !peopleOnly || r.username),
        ),
      )
      .catch(() => setRecent([]));
  }, [peopleOnly]);

  useEffect(() => {
    if (q.length < 2) return;
    const t = setTimeout(() => {
      void api
        .searchProfiles(q)
        .then((users) =>
          setFound({
            q,
            items: users
              .filter((u) => u.id !== user?.id)
              .map((u) => ({
                key: `u:${u.username}`,
                title: u.fullName || u.username,
                subtitle: u.username,
                avatarUrl: u.avatarUrl,
                username: u.username,
              })),
          }),
        )
        .catch(() => setFound({ q, items: [] }));
    }, 250);
    return () => clearTimeout(t);
  }, [q, user?.id]);

  const rows = useMemo(() => {
    const needle = q.toLowerCase();
    const base = (recent ?? []).filter(
      (r) =>
        !needle ||
        r.title.toLowerCase().includes(needle) ||
        r.subtitle?.toLowerCase().includes(needle),
    );
    const results = q.length >= 2 && found?.q === q ? found.items : [];
    const seen = new Set(base.map((r) => r.key));
    return [...base, ...results.filter((r) => !seen.has(r.key))];
  }, [recent, found, q]);

  function toggle(r: Recipient) {
    haptics.select();
    setPicked((prev) => {
      const next = new Map(prev);
      if (next.has(r.key)) next.delete(r.key);
      else next.set(r.key, r);
      return next;
    });
  }

  const count = picked.size;

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
          <Ionicons name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>{title}</Text>
        <View style={{ width: 26 }} />
      </View>
      <View style={styles.search}>
        <Field
          value={query}
          onChangeText={setQuery}
          placeholder="Search people"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </View>
      {recent === null ? (
        <ActivityIndicator color={colors.accent} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            !query.trim() && rows.length > 0 ? (
              <Text style={styles.section}>Recent</Text>
            ) : null
          }
          ListEmptyComponent={
            searching ? (
              <ActivityIndicator
                color={colors.accent}
                style={{ marginTop: 24 }}
              />
            ) : (
              <Text style={styles.empty}>
                {query.trim()
                  ? "No one found"
                  : "No chats yet. Search for someone above."}
              </Text>
            )
          }
          renderItem={({ item }) => {
            const on = picked.has(item.key);
            return (
              <Pressable
                onPress={() => toggle(item)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && styles.rowPressed,
                ]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
              >
                <Avatar uri={item.avatarUrl} name={item.title} size={44} />
                <View style={styles.meta}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.title}
                  </Text>
                  {item.subtitle ? (
                    <Text style={styles.sub} numberOfLines={1}>
                      {item.subtitle}
                    </Text>
                  ) : null}
                </View>
                <View style={[styles.check, on && styles.checkOn]}>
                  {on ? (
                    <Ionicons name="checkmark" size={16} color="#fff" />
                  ) : null}
                </View>
              </Pressable>
            );
          }}
        />
      )}
      <View style={styles.footer}>
        <Button
          label={count > 1 ? `${actionLabel} (${count})` : actionLabel}
          onPress={() => onSubmit([...picked.values()])}
          disabled={count === 0}
          loading={busy}
          size="lg"
        />
      </View>
    </SafeAreaView>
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
    },
    title: { fontSize: 17, fontWeight: "700", color: colors.text },
    search: { paddingHorizontal: space.md, paddingBottom: space.sm },
    list: { paddingHorizontal: space.md, paddingBottom: space.lg },
    section: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.muted,
      marginTop: 4,
      marginBottom: 6,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 10,
      paddingHorizontal: 6,
      borderRadius: radius.md,
    },
    rowPressed: { backgroundColor: colors.hover },
    meta: { flex: 1 },
    name: { fontWeight: "600", fontSize: 15, color: colors.text },
    sub: { color: colors.muted, fontSize: 13, marginTop: 1 },
    check: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
    empty: {
      textAlign: "center",
      color: colors.muted,
      marginTop: 40,
      paddingHorizontal: space.md,
    },
    footer: {
      padding: space.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.bg,
    },
  }),
);
