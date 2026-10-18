import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { router, Stack, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { PostItem, PublicProfile, StoryHighlight } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { Avatar, Button, Empty } from "@/components/ui";
import { GridTile } from "@/components/grid-tile";
import { GridSkeleton, ProfileSkeleton } from "@/components/skeleton";
import {
  ProfileTabBar,
  profileTabEmpty,
  useProfileTabs,
} from "@/components/profile-tabs";

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const { width } = useWindowDimensions();
  const tile = (width - 2) / 3;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [highlights, setHighlights] = useState<StoryHighlight[]>([]);
  const [loading, setLoading] = useState(true);
  const tabs = useProfileTabs(user?.username, posts);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [p, list, hl] = await Promise.all([
        api.getProfile(user.username),
        api.getUserPosts(user.username),
        api.listHighlights(user.username).catch(() => [] as StoryHighlight[]),
      ]);
      setProfile(p);
      setPosts(list);
      setHighlights(hl);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading || !profile) return <ProfileSkeleton />;

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: profile.username,
          headerRight: () => (
            <Pressable onPress={() => router.push("/settings")} hitSlop={8}>
              <Ionicons name="settings-outline" size={22} color={colors.text} />
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={tabs.data}
        keyExtractor={(item) => item.id}
        numColumns={3}
        ListHeaderComponent={
          <>
            <View style={styles.header}>
              <Avatar
                uri={profile.avatarUrl}
                name={profile.fullName || profile.username}
                size={86}
              />
              <Text style={styles.name}>
                {profile.fullName || profile.username}
              </Text>
              <Text style={styles.bio}>{profile.bio || "No bio yet."}</Text>
              <View style={styles.stats}>
                <Stat label="Posts" value={profile.postsCount} />
                <Stat label="Followers" value={profile.followersCount} />
                <Stat label="Following" value={profile.followingCount} />
              </View>
              {highlights.length ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.highlights}
                >
                  {highlights.map((h) => (
                    <Pressable
                      key={h.id}
                      style={styles.highlightItem}
                      onPress={() =>
                        router.push(`/highlight/${h.id}` as unknown as Href)
                      }
                    >
                      {h.coverUrl ? (
                        <Image
                          source={{ uri: mediaUrl(h.coverUrl) }}
                          style={styles.highlightCover}
                          contentFit="cover"
                        />
                      ) : (
                        <View style={[styles.highlightCover, styles.highlightEmpty]}>
                          <Ionicons name="sparkles" size={18} color={colors.muted} />
                        </View>
                      )}
                      <Text style={styles.highlightLabel} numberOfLines={1}>
                        {h.title}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
              <View style={styles.actions}>
                <Button
                  label="Saved"
                  variant="secondary"
                  onPress={() => router.push("/saved" as unknown as Href)}
                />
                <Button
                  label="Go live"
                  variant="secondary"
                  onPress={() => router.push("/live" as unknown as Href)}
                />
                <Button
                  label="Messages"
                  variant="secondary"
                  onPress={() => router.push("/messages")}
                />
                <Button
                  label="Log out"
                  variant="ghost"
                  onPress={() => {
                    void logout().then(() => router.replace("/(auth)/login"));
                  }}
                />
              </View>
            </View>
            <ProfileTabBar
              tab={tabs.tab}
              onChange={tabs.setTab}
              showSaved
            />
          </>
        }
        ListEmptyComponent={
          tabs.loading ? (
            <GridSkeleton count={9} />
          ) : (
            <Empty {...profileTabEmpty(tabs.tab, true)} />
          )
        }
        renderItem={({ item }) => (
          <GridTile
            url={item.imageUrl}
            mediaType={item.mediaType}
            size={tile}
          />
        )}
      />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    alignItems: "center",
    padding: space.xl,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: 2,
  },
  name: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: "600",
    color: colors.text,
  },
  bio: {
    marginTop: 6,
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
  },
  stats: {
    flexDirection: "row",
    gap: 28,
    marginTop: 18,
  },
  stat: { alignItems: "center" },
  statValue: { fontSize: 17, fontWeight: "700", color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted, marginTop: 2 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 18,
  },
  highlights: {
    gap: 12,
    marginTop: 16,
    paddingHorizontal: 4,
    alignItems: "flex-start",
  },
  highlightItem: { width: 72, alignItems: "center" },
  highlightCover: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: colors.border,
  },
  highlightEmpty: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.soft,
  },
  highlightLabel: {
    marginTop: 4,
    fontSize: 11,
    color: colors.text,
    fontWeight: "500",
    maxWidth: 72,
    textAlign: "center",
  },
});
