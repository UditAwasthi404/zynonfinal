import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { api, ApiError } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { PostItem, PublicProfile } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Button, Empty, Loading } from "@/components/ui";

export default function UserProfileScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const { width } = useWindowDimensions();
  const tile = (width - 2) / 3;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!username) return;
    try {
      const [p, list] = await Promise.all([
        api.getProfile(username),
        api.getUserPosts(username).catch(() => [] as PostItem[]),
      ]);
      setProfile(p);
      setPosts(list);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Profile not found");
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Loading />;
  if (!profile) {
    return <Empty title="Profile not found" subtitle={error ?? undefined} />;
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: profile.username }} />
      <FlatList
        data={profile.canViewContent ? posts : []}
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
            <Text style={styles.bio}>{profile.bio || ""}</Text>
            <View style={styles.stats}>
              <Text style={styles.stat}>{profile.postsCount} posts</Text>
              <Text style={styles.stat}>
                {profile.followersCount} followers
              </Text>
              <Text style={styles.stat}>
                {profile.followingCount} following
              </Text>
            </View>
            {!profile.isOwnProfile ? (
              <View style={styles.actions}>
                <Button
                  label={
                    profile.isFollowing
                      ? "Following"
                      : profile.hasPendingRequest
                        ? "Requested"
                        : "Follow"
                  }
                  variant={profile.isFollowing ? "secondary" : "primary"}
                  loading={busy}
                  onPress={() => {
                    setBusy(true);
                    void (async () => {
                      try {
                        if (profile.isFollowing) {
                          await api.unfollow(profile.username);
                          setProfile({
                            ...profile,
                            isFollowing: false,
                            followersCount: Math.max(
                              0,
                              profile.followersCount - 1,
                            ),
                          });
                        } else {
                          const res = await api.follow(profile.username);
                          setProfile({
                            ...profile,
                            isFollowing: res.following,
                            hasPendingRequest: res.requested,
                            followersCount: res.following
                              ? profile.followersCount + 1
                              : profile.followersCount,
                          });
                        }
                      } finally {
                        setBusy(false);
                      }
                    })();
                  }}
                />
                <Button
                  label="Message"
                  variant="secondary"
                  onPress={() => {
                    void (async () => {
                      try {
                        const msg = await api.sendMessage(
                          profile.username,
                          "👋",
                        );
                        if (msg.conversationId) {
                          router.push(`/messages/${msg.conversationId}`);
                        } else {
                          router.push("/messages");
                        }
                      } catch (err) {
                        Alert.alert(
                          "Could not message",
                          err instanceof ApiError
                            ? err.message
                            : "Try again",
                        );
                      }
                    })();
                  }}
                />
              </View>
            ) : null}
            {profile.isPrivate && !profile.canViewContent ? (
              <Text style={styles.private}>This account is private</Text>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          profile.canViewContent ? (
            <Empty title="No posts yet" />
          ) : (
            <Empty title="Follow to see posts" />
          )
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    alignItems: "center",
    padding: space.xl,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: 2,
    gap: 8,
  },
  name: { fontSize: 20, fontWeight: "600", color: colors.text },
  bio: { fontSize: 14, color: colors.muted, textAlign: "center" },
  stats: { flexDirection: "row", gap: 16, marginVertical: 8 },
  stat: { fontSize: 13, color: colors.text, fontWeight: "500" },
  private: { marginTop: 8, color: colors.muted, fontSize: 13 },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
});
