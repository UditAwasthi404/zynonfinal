import { useState } from "react";
import {
  Alert,
  Modal,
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
import { mediaUrl } from "@/lib/config";
import type { PostItem } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { Avatar, Button, Field } from "./ui";
import { CommentsSheet } from "./comments-sheet";

function PostMedia({ post }: { post: PostItem }) {
  const uri = mediaUrl(post.imageUrl);
  const isVideo = post.mediaType === "VIDEO";
  const player = useVideoPlayer(isVideo ? uri : null, (p) => {
    p.loop = true;
    p.muted = true;
  });

  if (isVideo) {
    return (
      <VideoView
        player={player}
        style={styles.image}
        contentFit="cover"
        nativeControls
      />
    );
  }

  return (
    <Image source={{ uri }} style={styles.image} contentFit="cover" />
  );
}

export function PostCard({
  post: initial,
  onUpdated,
}: {
  post: PostItem;
  onUpdated?: (p: PostItem) => void;
}) {
  const [post, setPost] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUser, setShareUser] = useState("");
  const [sharing, setSharing] = useState(false);
  const author = post.author;

  async function toggleLike() {
    if (busy || post.likedByViewer === undefined) return;
    setBusy(true);
    const next = !post.likedByViewer;
    const optimistic = {
      ...post,
      likedByViewer: next,
      likesCount: Math.max(0, (post.likesCount ?? 0) + (next ? 1 : -1)),
    };
    setPost(optimistic);
    onUpdated?.(optimistic);
    try {
      const res = next
        ? await api.likePost(post.id)
        : await api.unlikePost(post.id);
      const synced = {
        ...optimistic,
        likedByViewer: res.liked,
        likesCount: res.likesCount,
      };
      setPost(synced);
      onUpdated?.(synced);
    } catch {
      setPost(post);
      onUpdated?.(post);
    } finally {
      setBusy(false);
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

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        {author ? (
          <Link href={`/user/${author.username}`} asChild>
            <Pressable style={styles.author}>
              <Avatar
                uri={author.avatarUrl}
                name={author.fullName || author.username}
                size={36}
              />
              <View>
                <Text style={styles.name}>
                  {author.fullName || author.username}
                </Text>
                <Text style={styles.handle}>@{author.username}</Text>
              </View>
            </Pressable>
          </Link>
        ) : null}
      </View>
      <PostMedia post={post} />
      <View style={styles.actions}>
        <Pressable onPress={() => void toggleLike()} style={styles.action}>
          <Ionicons
            name={post.likedByViewer ? "heart" : "heart-outline"}
            size={24}
            color={post.likedByViewer ? colors.accent : colors.text}
          />
          <Text style={styles.actionLabel}>{post.likesCount ?? 0}</Text>
        </Pressable>
        <Pressable
          onPress={() => setCommentsOpen(true)}
          style={styles.action}
        >
          <Ionicons name="chatbubble-outline" size={22} color={colors.text} />
          <Text style={styles.actionLabel}>{post.commentsCount ?? 0}</Text>
        </Pressable>
        <Pressable onPress={() => setShareOpen(true)} style={styles.action}>
          <Ionicons name="paper-plane-outline" size={22} color={colors.text} />
        </Pressable>
      </View>
      {post.caption ? (
        <Text style={styles.caption}>
          {author ? (
            <Text style={styles.captionUser}>{author.username} </Text>
          ) : null}
          {post.caption}
        </Text>
      ) : null}
      <CommentsSheet
        postId={post.id}
        visible={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        onCountChange={(count) => {
          const next = { ...post, commentsCount: count };
          setPost(next);
          onUpdated?.(next);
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
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: space.lg,
    overflow: "hidden",
  },
  header: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  author: { flexDirection: "row", alignItems: "center", gap: 10 },
  name: { fontSize: 14, fontWeight: "600", color: colors.text },
  handle: { fontSize: 12, color: colors.muted },
  image: { width: "100%", aspectRatio: 1, backgroundColor: colors.soft },
  actions: {
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  action: { flexDirection: "row", alignItems: "center", gap: 6 },
  actionLabel: { fontSize: 14, fontWeight: "500", color: colors.text },
  caption: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
  },
  captionUser: { fontWeight: "600" },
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
