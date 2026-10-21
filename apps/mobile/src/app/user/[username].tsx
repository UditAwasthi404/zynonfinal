import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { api, ApiError } from "@/lib/api";
import type { PostItem, PublicProfile } from "@/lib/types";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Avatar, Button, Empty } from "@/components/ui";
import { GridTile } from "@/components/grid-tile";
import { GridSkeleton, ProfileSkeleton } from "@/components/skeleton";
import {
  ProfileTabBar,
  profileTabEmpty,
  useProfileTabs,
} from "@/components/profile-tabs";
import { haptics } from "@/lib/haptics";
import { toast } from "@/lib/toast";

export default function UserProfileScreen() {
  const styles = useStyles();
  const { username } = useLocalSearchParams<{ username: string }>();
  const { width } = useWindowDimensions();
  const tile = (width - 2) / 3;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const tabs = useProfileTabs(username, posts);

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

  if (loading) return <ProfileSkeleton />;
  if (!profile) {
    return <Empty title="Profile not found" subtitle={error ?? undefined} />;
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: profile.username }} />
      <FlatList
        data={profile.canViewContent ? tabs.data : []}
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
                      if (busy) return;
                      setBusy(true);
                      haptics.tap();
                      const prev = profile;
                      void (async () => {
                        try {
                          if (prev.isFollowing) {
                            // Optimistic unfollow.
                            setProfile({
                              ...prev,
                              isFollowing: false,
                              followersCount: Math.max(0, prev.followersCount - 1),
                            });
                            await api.unfollow(prev.username);
                          } else {
                            const res = await api.follow(prev.username);
                            setProfile({
                              ...prev,
                              isFollowing: res.following,
                              hasPendingRequest: res.requested,
                              followersCount: res.following
                                ? prev.followersCount + 1
                                : prev.followersCount,
                            });
                          }
                        } catch (err) {
                          setProfile(prev);
                          toast.error(
                            err instanceof ApiError ? err.message : "Couldn't update follow. Try again.",
                          );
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
                        const sayHi = async () => {
                          try {
                            const msg = await api.sendMessage(profile.username, "👋");
                            haptics.tap();
                            router.push(
                              msg.conversationId
                                ? `/messages/${msg.conversationId}`
                                : "/messages",
                            );
                          } catch (err) {
                            toast.error(
                              err instanceof ApiError ? err.message : "Couldn't message. Try again.",
                            );
                          }
                        };
                        // Open the existing chat if there is one — never send
                        // a message the user didn't write.
                        const inbox = await api.listInbox().catch(() => []);
                        const existing = inbox.find(
                          (t) =>
                            t.kind !== "GROUP" &&
                            t.otherUser?.username.toLowerCase() ===
                              profile.username.toLowerCase(),
                        );
                        if (existing) {
                          router.push(`/messages/${existing.id}`);
                          return;
                        }
                        Alert.alert(
                          `Message @${profile.username}`,
                          "Start the chat with a wave?",
                          [
                            { text: "Cancel", style: "cancel" },
                            { text: "Send 👋", onPress: () => void sayHi() },
                          ],
                        );
                      })();
                    }}
                  />
                </View>
              ) : null}
              {profile.isPrivate && !profile.canViewContent ? (
                <Text style={styles.private}>This account is private</Text>
              ) : null}
            </View>
            {profile.canViewContent ? (
              <ProfileTabBar
                tab={tabs.tab}
                onChange={tabs.setTab}
                showSaved={profile.isOwnProfile}
              />
            ) : null}
          </>
        }
        ListEmptyComponent={
          !profile.canViewContent ? (
            <Empty title="Follow to see posts" />
          ) : tabs.loading ? (
            <GridSkeleton count={9} />
          ) : (
            <Empty {...profileTabEmpty(tabs.tab, profile.isOwnProfile)} />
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

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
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
  }),
);
