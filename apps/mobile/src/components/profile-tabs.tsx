import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/lib/api";
import type { PostItem } from "@/lib/types";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { haptics } from "@/lib/haptics";

export type ProfileTab = "posts" | "reels" | "tagged" | "saved";

const ICON: Record<ProfileTab, [keyof typeof Ionicons.glyphMap, keyof typeof Ionicons.glyphMap]> = {
  posts: ["grid", "grid-outline"],
  reels: ["film", "film-outline"],
  tagged: ["person-circle", "person-circle-outline"],
  saved: ["bookmark", "bookmark-outline"],
};

const EMPTY: Record<ProfileTab, { own: [string, string]; other: [string, string] }> = {
  posts: {
    own: ["No posts yet", "Share your first photo."],
    other: ["No posts yet", "When they share, you'll see it here."],
  },
  reels: {
    own: ["No reels yet", "Short videos you share show up here."],
    other: ["No reels yet", ""],
  },
  tagged: {
    own: ["No tagged posts", "When people tag you in posts, they'll appear here."],
    other: ["No tagged posts", ""],
  },
  saved: {
    own: ["Nothing saved yet", "Tap the bookmark on any post. Only you can see what you've saved."],
    other: ["", ""],
  },
};

export function profileTabEmpty(tab: ProfileTab, own: boolean) {
  const [title, subtitle] = own ? EMPTY[tab].own : EMPTY[tab].other;
  return { title, subtitle: subtitle || undefined };
}

/**
 * Tab state + data for a profile grid. Posts/Reels come from the already
 * loaded `posts`; Tagged and Saved are fetched lazily the first time.
 */
export function useProfileTabs(username: string | undefined, posts: PostItem[]) {
  const [tab, setTab] = useState<ProfileTab>("posts");
  const [extra, setExtra] = useState<{ tagged?: PostItem[]; saved?: PostItem[] }>({});
  const needs = (tab === "tagged" || tab === "saved") && extra[tab] === undefined;

  useEffect(() => {
    if (!needs || !username) return;
    let cancelled = false;
    const key = tab as "tagged" | "saved";
    const req = key === "tagged" ? api.getTaggedPosts(username) : api.listSaved();
    const put = (list: PostItem[]) => {
      if (!cancelled) setExtra((prev) => ({ ...prev, [key]: list }));
    };
    req.then(put).catch(() => put([]));
    return () => {
      cancelled = true;
    };
  }, [needs, tab, username]);

  const data =
    tab === "posts"
      ? posts
      : tab === "reels"
        ? posts.filter((p) => p.isReel)
        : (extra[tab] ?? []);

  return {
    tab,
    setTab,
    data,
    loading: needs,
    /** Drop cached Tagged/Saved lists (pull-to-refresh). */
    reset: () => setExtra({}),
  };
}

export function ProfileTabBar({
  tab,
  onChange,
  showSaved,
}: {
  tab: ProfileTab;
  onChange: (t: ProfileTab) => void;
  showSaved: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const tabs: ProfileTab[] = showSaved
    ? ["posts", "reels", "tagged", "saved"]
    : ["posts", "reels", "tagged"];
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {tabs.map((t) => {
        const active = t === tab;
        return (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityLabel={t}
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (t !== tab) haptics.select();
              onChange(t);
            }}
            style={[styles.tab, active && styles.tabActive]}
            hitSlop={4}
          >
            <Ionicons
              name={ICON[t][active ? 0 : 1]}
              size={22}
              color={active ? colors.text : colors.muted}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    bar: {
      flexDirection: "row",
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      marginTop: 8,
    },
    tab: {
      flex: 1,
      alignItems: "center",
      paddingVertical: 10,
      borderBottomWidth: 1.5,
      borderBottomColor: "transparent",
    },
    tabActive: { borderBottomColor: colors.accent },
  }),
);
