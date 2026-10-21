import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { api } from "@/lib/api";
import type { NotificationItem } from "@/lib/types";
import { fonts, space, type } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Avatar, Empty } from "@/components/ui";
import { RowSkeleton } from "@/components/skeleton";

function actorName(a: { fullName: string | null; username: string }) {
  return a.fullName?.trim() || a.username;
}

function likeCopy(n: NotificationItem) {
  const agg = n.aggregation;
  const noun =
    agg?.target === "story" ? "story" : agg?.target === "note" ? "note" : "post";
  const actors = agg?.actors?.length ? agg.actors : [n.actor];
  const count = agg?.count ?? 1;
  const a = actorName(actors[0]!);
  const b = actors[1] ? actorName(actors[1]) : null;
  if (count <= 1 || !b) return `${a} liked your ${noun}`;
  if (count === 2) return `${a} and ${b} liked your ${noun}`;
  const others = Math.max(1, count - 2);
  return `${a}, ${b} and ${others} others liked your ${noun}`;
}

function copy(n: NotificationItem) {
  const name = actorName(n.actor);
  switch (n.type) {
    case "LIKE":
      return likeCopy(n);
    case "COMMENT":
      return n.preview
        ? `${name} commented: ${n.preview}`
        : `${name} commented on your post`;
    case "FOLLOW":
      return `${name} started following you`;
    case "FOLLOW_REQUEST":
      return `${name} requested to follow you`;
    case "FOLLOW_ACCEPT":
      return `${name} accepted your follow request`;
    default:
      return "New notification";
  }
}

export default function NotificationsScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const page = await api.listNotifications();
      setItems(page.items);
      void api.markNotificationsRead().catch(() => undefined);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <RowSkeleton count={10} />;

  return (
    <FlatList
      style={styles.screen}
      data={items}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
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
          title="You’re all caught up"
          subtitle="Likes, comments, and follows show up here."
        />
      }
      renderItem={({ item }) => (
        <Pressable
          style={[styles.row, !item.readAt && styles.unread]}
          onPress={() => router.push(`/user/${item.actor.username}`)}
        >
          <Avatar
            uri={item.actor.avatarUrl}
            name={item.actor.fullName || item.actor.username}
            size={44}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.text}>{copy(item)}</Text>
            <Text style={styles.time}>
              {new Date(item.createdAt).toLocaleDateString()}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    list: { paddingBottom: 40, paddingHorizontal: space.sm, paddingTop: space.sm },
    row: {
      flexDirection: "row",
      gap: 12,
      paddingHorizontal: space.lg,
      paddingVertical: 14,
      marginBottom: 8,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    unread: {
      backgroundColor: colors.accentTint,
      borderColor: colors.accentSoft,
    },
    text: {
      fontSize: 14,
      fontFamily: fonts.body,
      color: colors.text,
      lineHeight: 20,
    },
    time: {
      marginTop: 4,
      ...type.overline,
      fontSize: 10,
      color: colors.muted,
    },
  }),
);
