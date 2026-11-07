import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Extrapolation,
  FadeIn,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { PostItem, PublicProfile } from "@zynon/shared";
import { ApiError, api } from "@/lib/api";
import { colors } from "@/lib/theme";
import { haptics } from "@/lib/haptics";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Avatar } from "./avatar";
import { BioText } from "./bio-text";
import { PostsGrid } from "./posts-grid";
import { ProfileTabs, type ProfileTab } from "./profile-tabs";

function compact(n: number) {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(n / 1000).toFixed(1)}k`;
  if (n < 1_000_000) return `${Math.round(n / 1000)}k`;
  return `${(n / 1_000_000).toFixed(1)}m`;
}

export function ProfileScreen({ username }: { username: string }) {
  const { logout } = useAuth();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [tagged, setTagged] = useState<PostItem[] | null>(null);
  const [saved, setSaved] = useState<PostItem[] | null>(null);
  const [tab, setTab] = useState<ProfileTab>("posts");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  const scrollY = useSharedValue(0);

  const load = useCallback(async () => {
    setError(null);
    try {
      const p = await api.getProfile(username);
      setProfile(p);
      if (p.canViewContent) {
        const list = await api.listPosts(username).catch(() => [] as PostItem[]);
        setPosts(list);
      } else {
        setPosts([]);
      }
    } catch (err) {
      setProfile(null);
      setPosts([]);
      setError(err instanceof ApiError ? err.message : "Profile not found");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [username]);

  useEffect(() => {
    setLoading(true);
    setTab("posts");
    setTagged(null);
    setSaved(null);
    void load();
  }, [load]);

  useEffect(() => {
    if (!profile?.canViewContent) return;
    if (tab === "tagged" && tagged === null) {
      void api.listTaggedPosts(username).then(setTagged).catch(() => setTagged([]));
    }
    if (tab === "saved" && profile.isOwnProfile && saved === null) {
      void api.listSavedPosts().then(setSaved).catch(() => setSaved([]));
    }
  }, [tab, profile, tagged, saved, username]);

  const gridPosts = useMemo(() => {
    if (tab === "reels") return posts.filter((p) => p.isReel);
    if (tab === "tagged") return tagged ?? [];
    if (tab === "saved") return saved ?? [];
    return posts;
  }, [tab, posts, tagged, saved]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });

  const headerAnim = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(scrollY.value, [0, 120], [0, -18], Extrapolation.CLAMP),
      },
      {
        scale: interpolate(scrollY.value, [-80, 0], [1.08, 1], Extrapolation.CLAMP),
      },
    ],
    opacity: interpolate(scrollY.value, [0, 160], [1, 0.82], Extrapolation.CLAMP),
  }));

  async function toggleFollow() {
    if (!profile || profile.isOwnProfile || followBusy) return;
    setFollowBusy(true);
    const prev = profile;
    const leaving = prev.isFollowing || prev.hasPendingRequest;
    setProfile({
      ...prev,
      isFollowing: false,
      hasPendingRequest: leaving ? false : prev.isPrivate,
      followersCount: leaving
        ? Math.max(0, prev.followersCount - (prev.isFollowing ? 1 : 0))
        : prev.isPrivate
          ? prev.followersCount
          : prev.followersCount + 1,
      ...(leaving
        ? {}
        : prev.isPrivate
          ? { hasPendingRequest: true, isFollowing: false }
          : { isFollowing: true, hasPendingRequest: false }),
    });
    void haptics.heavy();
    try {
      const res = leaving
        ? await api.unfollow(username)
        : await api.follow(username);
      setProfile((p) =>
        p
          ? {
              ...p,
              isFollowing: res.following,
              hasPendingRequest: res.requested,
            }
          : p,
      );
      void haptics.success();
    } catch {
      setProfile(prev);
      void haptics.warn();
    } finally {
      setFollowBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (error || !profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Profile not found"}</Text>
        <Button onPress={() => void load()}>Try again</Button>
      </View>
    );
  }

  const followLabel = profile.isFollowing
    ? "Following"
    : profile.hasPendingRequest
      ? "Requested"
      : "Follow";

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Text style={styles.topUser} numberOfLines={1}>
          @{profile.username}
        </Text>
        <View style={styles.topActions}>
          <PressableScale
            haptic="tap"
            onPress={() => {
              void Share.share({
                message: `https://zynon.app/${profile.username}`,
              });
            }}
            style={styles.iconBtn}
          >
            <Ionicons name="share-outline" size={22} color={colors.text} />
          </PressableScale>
          {profile.isOwnProfile ? (
            <PressableScale
              haptic="tap"
              onPress={() => void logout().then(() => router.replace("/login"))}
              style={styles.iconBtn}
            >
              <Ionicons name="log-out-outline" size={22} color={colors.text} />
            </PressableScale>
          ) : null}
        </View>
      </View>

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.accent}
            onRefresh={() => {
              setRefreshing(true);
              void haptics.select();
              void load();
            }}
          />
        }
      >
        <Animated.View entering={FadeIn.duration(280)} style={[styles.header, headerAnim]}>
          <PressableScale
            haptic="tap"
            disabled={!profile.isOwnProfile}
            onPress={() => profile.isOwnProfile && router.push("/profile/edit")}
          >
            <Avatar
              uri={profile.avatarUrl}
              name={profile.fullName || profile.username}
              size="xl"
              ring
            />
          </PressableScale>

          <View style={styles.statsRow}>
            <Stat label="Posts" value={compact(profile.postsCount)} />
            <PressableScale
              haptic="select"
              onPress={() =>
                router.push({
                  pathname: "/profile/follows",
                  params: { username: profile.username, mode: "followers" },
                })
              }
            >
              <Stat label="Followers" value={compact(profile.followersCount)} />
            </PressableScale>
            <PressableScale
              haptic="select"
              onPress={() =>
                router.push({
                  pathname: "/profile/follows",
                  params: { username: profile.username, mode: "following" },
                })
              }
            >
              <Stat label="Following" value={compact(profile.followingCount)} />
            </PressableScale>
          </View>
        </Animated.View>

        <View style={styles.meta}>
          {profile.fullName ? <Text style={styles.name}>{profile.fullName}</Text> : null}
          <Text style={styles.handle}>@{profile.username}</Text>
          {profile.bio ? <BioText bio={profile.bio} style={styles.bio} /> : null}
          {profile.profileMusicTitle ? (
            <View style={styles.music}>
              <Ionicons name="musical-notes" size={14} color={colors.accentText} />
              <Text style={styles.musicText} numberOfLines={1}>
                {profile.profileMusicTitle}
                {profile.profileMusicArtist ? ` · ${profile.profileMusicArtist}` : ""}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          {profile.isOwnProfile ? (
            <>
              <PressableScale
                haptic="tap"
                style={styles.secondaryBtn}
                onPress={() => router.push("/profile/edit")}
              >
                <Text style={styles.secondaryLabel}>Edit profile</Text>
              </PressableScale>
              <PressableScale
                haptic="tap"
                style={styles.secondaryBtn}
                onPress={() => {
                  void Share.share({
                    message: `https://zynon.app/${profile.username}`,
                  });
                }}
              >
                <Text style={styles.secondaryLabel}>Share profile</Text>
              </PressableScale>
            </>
          ) : (
            <>
              <PressableScale
                haptic="heavy"
                disabled={followBusy || profile.isBlockedByViewer}
                style={[
                  styles.primaryBtn,
                  (profile.isFollowing || profile.hasPendingRequest) && styles.secondaryBtn,
                ]}
                onPress={() => void toggleFollow()}
              >
                <Text
                  style={[
                    styles.primaryLabel,
                    (profile.isFollowing || profile.hasPendingRequest) && styles.secondaryLabel,
                  ]}
                >
                  {followLabel}
                </Text>
              </PressableScale>
              <PressableScale haptic="tap" style={styles.secondaryBtn}>
                <Text style={styles.secondaryLabel}>Message</Text>
              </PressableScale>
            </>
          )}
        </View>

        {profile.canViewContent ? (
          <>
            <ProfileTabs
              value={tab}
              isOwnProfile={profile.isOwnProfile}
              onChange={(next) => {
                setTab(next);
                void haptics.select();
              }}
            />
            {(tab === "tagged" && tagged === null) || (tab === "saved" && saved === null) ? (
              <View style={styles.gridLoading}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : (
              <PostsGrid
                posts={gridPosts}
                emptyLabel={
                  tab === "reels"
                    ? "No reels yet"
                    : tab === "tagged"
                      ? "No tagged posts"
                      : tab === "saved"
                        ? "No saved posts"
                        : "No posts yet"
                }
              />
            )}
          </>
        ) : (
          <View style={styles.locked}>
            <Ionicons name="lock-closed" size={28} color={colors.muted} />
            <Text style={styles.lockedTitle}>This account is private</Text>
            <Text style={styles.lockedBody}>Follow to see their photos and videos.</Text>
          </View>
        )}
      </Animated.ScrollView>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
    backgroundColor: colors.bg,
  },
  error: { color: colors.danger, fontWeight: "600", textAlign: "center" },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topUser: { fontSize: 18, fontWeight: "700", color: colors.text, flex: 1 },
  topActions: { flexDirection: "row", gap: 4 },
  iconBtn: { padding: 8, borderRadius: 999 },
  scroll: { paddingBottom: 40 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  statsRow: { flex: 1, flexDirection: "row", justifyContent: "space-around" },
  stat: { alignItems: "center", minWidth: 64 },
  statValue: { fontSize: 17, fontWeight: "700", color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted, marginTop: 2, fontWeight: "500" },
  meta: { paddingHorizontal: 16, paddingTop: 14, gap: 4 },
  name: { fontSize: 15, fontWeight: "700", color: colors.text },
  handle: { fontSize: 13, color: colors.muted, fontWeight: "500" },
  bio: { marginTop: 6 },
  music: {
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: colors.surfaceSoft,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  musicText: { fontSize: 12, color: colors.accentText, fontWeight: "600", maxWidth: 240 },
  actions: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
  },
  primaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryLabel: { color: colors.bg, fontWeight: "700", fontSize: 14 },
  secondaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surfaceSoft,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryLabel: { color: colors.text, fontWeight: "700", fontSize: 14 },
  gridLoading: { paddingVertical: 40, alignItems: "center" },
  locked: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  lockedTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  lockedBody: { fontSize: 14, color: colors.muted, textAlign: "center" },
});
