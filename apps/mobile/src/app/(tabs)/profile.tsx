import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { router, Stack } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { PostItem, PublicProfile } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { Avatar, Button, Empty, Loading } from "@/components/ui";

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const { width } = useWindowDimensions();
  const tile = (width - 2) / 3;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [p, list] = await Promise.all([
        api.getProfile(user.username),
        api.getUserPosts(user.username),
      ]);
      setProfile(p);
      setPosts(list);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading || !profile) return <Loading />;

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
        data={posts}
        keyExtractor={(item) => item.id}
        numColumns={3}
        ListHeaderComponent={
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
            <View style={styles.actions}>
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
        }
        ListEmptyComponent={
          <Empty title="No posts yet" subtitle="Share your first photo." />
        }
        renderItem={({ item }) => (
          <Image
            source={{ uri: mediaUrl(item.imageUrl) }}
            style={{ width: tile, height: tile, margin: 0.5 }}
            contentFit="cover"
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
    gap: 8,
    marginTop: 18,
  },
});
