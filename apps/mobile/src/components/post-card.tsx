import { useCallback, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Link } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import { isVideoMedia, mediaUrl } from "@/lib/config";
import type { PostItem } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Button, Field } from "./ui";
import { CommentsSheet } from "./comments-sheet";
import { PeopleSheet } from "./people-sheet";

function formatTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

function PostMedia({ post }: { post: PostItem }) {
  const uri = mediaUrl(post.imageUrl);
  const isVideo = isVideoMedia(post.mediaType, post.imageUrl);
  const player = useVideoPlayer(isVideo ? uri : null, (p) => {
    p.loop = true;
    p.muted = true;
  });

  if (!uri) {
    return <View style={[styles.image, { backgroundColor: colors.soft }]} />;
  }

  if (isVideo) {
    return (
      <VideoView
        player={player}
        style={styles.image}
        contentFit="contain"
        nativeControls
      />
    );
  }

  return <Image source={{ uri }} style={styles.image} contentFit="contain" />;
}

export function PostCard({
  post: initial,
  onUpdated,
  onRemoved,
}: {
  post: PostItem;
  onUpdated?: (p: PostItem) => void;
  onRemoved?: (id: string) => void;
}) {
  const [post, setPost] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [likersOpen, setLikersOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUser, setShareUser] = useState("");
  const [sharing, setSharing] = useState(false);
  const author = post.author;

  function sync(next: PostItem) {
    setPost(next);
    onUpdated?.(next);
  }

  const loadLikers = useCallback(
    () => api.listPostLikers(post.id),
    [post.id],
  );

  async function toggleLike() {
    if (post.likedByViewer === undefined) return;
    if (busy) return;
    setBusy(true);
    const prev = post;
    const next = !post.likedByViewer;
    const optimistic = {
      ...post,
      likedByViewer: next,
      likesCount: Math.max(0, (post.likesCount ?? 0) + (next ? 1 : -1)),
    };
    sync(optimistic);
    try {
      const res = next
        ? await api.likePost(post.id)
        : await api.unlikePost(post.id);
      sync({
        ...optimistic,
        likedByViewer: res.liked,
        likesCount: res.likesCount,
      });
    } catch {
      sync(prev);
    } finally {
      setBusy(false);
    }
  }

  async function toggleSave() {
    if (post.savedByViewer === undefined) return;
    if (saveBusy) return;
    setSaveBusy(true);
    const nextSaved = !post.savedByViewer;
    const prev = post;
    sync({ ...post, savedByViewer: nextSaved });
    try {
      if (nextSaved) await api.savePost(post.id);
      else await api.unsavePost(post.id);
    } catch {
      sync(prev);
    } finally {
      setSaveBusy(false);
    }
  }

  async function share() {
    const username = shareUser.trim().replace(/^@/, "");
    if (!username || sharing) return;
    setSharing(true);
    try {
      await api.sharePost({ postId: post.id, usernames: [username] });
      setShareOpen(false);
      setShareUser("");
      Alert.alert("Shared", `Sent to @${username}`);
    } catch (err) {
      Alert.alert(
        "Could not share",
        err instanceof ApiError ? err.message : "Try again",
      );
    } finally {
      setSharing(false);
    }
  }

  function openMenu() {
    const own = Boolean(post.isOwn);
    const options = own
      ? ["Delete", "Archive", "Cancel"]
      : author
        ? [`Unfollow @${author.username}`, "Cancel"]
        : ["Cancel"];
    const cancelButtonIndex = options.length - 1;
    const destructiveButtonIndex = own ? 0 : author ? 0 : undefined;

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options,
          cancelButtonIndex,
          destructiveButtonIndex,
        },
        (idx) => {
          void handleMenu(idx, own);
        },
      );
      return;
    }

    Alert.alert(
      "Post options",
      undefined,
      options.map((label, idx) => ({
        text: label,
        style:
          idx === cancelButtonIndex
            ? "cancel"
            : idx === destructiveButtonIndex
              ? "destructive"
              : "default",
        onPress: () => void handleMenu(idx, own),
      })),
    );
  }

  async function handleMenu(idx: number, own: boolean) {
    try {
      if (own) {
        if (idx === 0) {
          await api.deletePost(post.id);
          onRemoved?.(post.id);
        } else if (idx === 1) {
          await api.archivePost(post.id);
          onRemoved?.(post.id);
        }
        return;
      }
      if (author && idx === 0) {
        await api.unfollow(author.username);
      }
    } catch (err) {
      Alert.alert(
        "Action failed",
        err instanceof ApiError ? err.message : "Try again",
      );
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        {author ? (
          <Link href={`/user/${author.username}`} asChild>
            <Pressable style={styles.author}>
              <Avatar
                uri={author.avatarUrl}
                name={author.fullName || author.username}
                size={32}
              />
              <View>
                <Text style={styles.name}>{author.username}</Text>
                <Text style={styles.handle}>{formatTime(post.createdAt)}</Text>
              </View>
            </Pressable>
          </Link>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Pressable onPress={openMenu} hitSlop={10} style={styles.moreBtn}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
        </Pressable>
      </View>

      <PostMedia post={post} />

      <View style={styles.actions}>
        <Pressable onPress={() => void toggleLike()} style={styles.action}>
          <Ionicons
            name={post.likedByViewer ? "heart" : "heart-outline"}
            size={26}
            color={post.likedByViewer ? colors.accent : colors.text}
          />
        </Pressable>
        <Pressable
          onPress={() => setCommentsOpen(true)}
          style={styles.action}
        >
          <Ionicons name="chatbubble-outline" size={24} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => setShareOpen(true)} style={styles.action}>
          <Ionicons name="paper-plane-outline" size={24} color={colors.text} />
        </Pressable>
        <Pressable
          onPress={() => void toggleSave()}
          style={[styles.action, styles.save]}
        >
          <Ionicons
            name={post.savedByViewer ? "bookmark" : "bookmark-outline"}
            size={24}
            color={post.savedByViewer ? colors.accent : colors.text}
          />
        </Pressable>
      </View>

      {typeof post.likesCount === "number" ? (
        <Text style={styles.likes}>
          {post.likesCount.toLocaleString()}{" "}
          {post.likesCount === 1 ? "like" : "likes"}
        </Text>
      ) : null}

      {post.caption ? (
        <Text style={styles.caption}>
          {author ? (
            <Text style={styles.captionUser}>{author.username} </Text>
          ) : null}
          {post.caption}
        </Text>
      ) : null}

      <Pressable onPress={() => setCommentsOpen(true)}>
        <Text style={styles.viewComments}>
          {typeof post.commentsCount === "number" && post.commentsCount > 0
            ? `View all ${post.commentsCount} comments`
            : "Add a comment…"}
        </Text>
      </Pressable>

      <Text style={styles.time}>{formatTime(post.createdAt)}</Text>

      <CommentsSheet
        postId={post.id}
        visible={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        onCountChange={(count) => {
          const next = { ...post, commentsCount: count };
          sync(next);
        }}
      />

      <Modal
        visible={shareOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setShareOpen(false)}
      >
        <Pressable
          style={styles.shareBackdrop}
          onPress={() => setShareOpen(false)}
        >
          <SafeAreaView style={styles.shareCardWrap}>
            <Pressable style={styles.shareCard} onPress={() => undefined}>
              <Text style={styles.shareTitle}>Share post</Text>
              <Field
                value={shareUser}
                onChangeText={setShareUser}
                placeholder="Username"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Button
                label="Send"
                onPress={() => void share()}
                loading={sharing}
                disabled={!shareUser.trim()}
              />
            </Pressable>
          </SafeAreaView>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    marginBottom: space.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.lg,
    paddingVertical: 10,
  },
  author: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  name: { fontSize: 14, fontWeight: "600", color: colors.text },
  handle: { fontSize: 11, color: colors.muted, marginTop: 1 },
  moreBtn: { padding: 4 },
  image: { width: "100%", aspectRatio: 1, backgroundColor: colors.soft },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingTop: 8,
  },
  action: { paddingHorizontal: 8, paddingVertical: 4 },
  save: { marginLeft: "auto" },
  likes: {
    paddingHorizontal: space.lg,
    marginTop: 4,
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
  },
  caption: {
    paddingHorizontal: space.lg,
    paddingTop: 6,
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
  },
  captionUser: { fontWeight: "600" },
  viewComments: {
    paddingHorizontal: space.lg,
    paddingTop: 6,
    fontSize: 14,
    color: colors.muted,
  },
  time: {
    paddingHorizontal: space.lg,
    paddingTop: 4,
    paddingBottom: 12,
    fontSize: 11,
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  shareBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: space.xl,
  },
  shareCardWrap: { width: "100%" },
  shareCard: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: space.xl,
    gap: 12,
  },
  shareTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
});
