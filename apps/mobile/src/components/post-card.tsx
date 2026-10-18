import { useCallback, useRef, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  Dimensions,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Linking from "expo-linking";
import { Link } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import { haptics } from "@/lib/haptics";
import { postFrameRatio } from "@/lib/media-aspect";
import { useAutoMusic } from "@/lib/music-player";
import type { PostItem, SaveCollection } from "@/lib/types";
import { colors, radius, space } from "@/lib/theme";
import { Avatar, Button, Field } from "./ui";
import { MediaFrame } from "./media-frame";
import { MusicChip } from "./music-chip";
import { CommentsSheet } from "./comments-sheet";
import { PeopleSheet } from "./people-sheet";
import { RichCaption } from "./rich-caption";

const REPORT_REASONS = [
  { id: "SPAM" as const, label: "Spam" },
  { id: "HARASSMENT" as const, label: "Harassment" },
  { id: "HATE" as const, label: "Hate" },
  { id: "NUDITY" as const, label: "Nudity" },
  { id: "VIOLENCE" as const, label: "Violence" },
  { id: "IMPERSONATION" as const, label: "Impersonation" },
  { id: "OTHER" as const, label: "Other" },
];

const SCREEN_W = Dimensions.get("window").width;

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

function PostMedia({ post, active }: { post: PostItem; active: boolean }) {
  const slides =
    post.media && post.media.length > 0
      ? [...post.media].sort((a, b) => a.sortOrder - b.sortOrder)
      : [
          {
            url: post.imageUrl,
            mediaType: post.mediaType ?? "IMAGE",
            sortOrder: 0,
          },
        ];
  const [index, setIndex] = useState(0);
  // Every slide shares the first item's (clamped) ratio → card never reshapes.
  const ratio = postFrameRatio(post);
  const song = useAutoMusic(`post:${post.id}`, post.audioUrl, active);
  const volume = post.audioUrl ? 0.25 : 1;

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const x = e.nativeEvent.contentOffset.x;
    const i = Math.round(x / SCREEN_W);
    if (i !== index && i >= 0 && i < slides.length) setIndex(i);
  }

  const chip = post.audioUrl ? (
    <MusicChip
      title={post.audioTitle?.trim() || "Original audio"}
      soundOn={song.soundOn}
      playing={song.playing}
      onToggleSound={song.toggleSound}
    />
  ) : null;

  if (slides.length === 1) {
    const only = slides[0]!;
    return (
      <MediaFrame
        url={only.url}
        mediaType={only.mediaType}
        ratio={ratio}
        width={SCREEN_W}
        active={active}
        volume={volume}
        style={styles.mediaWrap}
      >
        {chip}
      </MediaFrame>
    );
  }

  return (
    <View style={[styles.mediaWrap, { width: SCREEN_W, aspectRatio: ratio }]}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {slides.map((s, i) => (
          <MediaFrame
            key={`${s.url}-${i}`}
            url={s.url}
            mediaType={s.mediaType}
            ratio={ratio}
            width={SCREEN_W}
            active={active && i === index}
            volume={volume}
          />
        ))}
      </ScrollView>
      <View style={[styles.dots, post.audioUrl ? { bottom: 48 } : null]}>
        {slides.map((_, i) => (
          <View
            key={i}
            style={[styles.dot, i === index && styles.dotActive]}
          />
        ))}
      </View>
      <View style={styles.counter}>
        <Text style={styles.counterText}>
          {index + 1}/{slides.length}
        </Text>
      </View>
      {chip}
    </View>
  );
}

export function PostCard({
  post: initial,
  onUpdated,
  onRemoved,
  active = true,
}: {
  post: PostItem;
  onUpdated?: (p: PostItem) => void;
  onRemoved?: (id: string) => void;
  /** ≥60% on screen (FlashList viewability) → play video + attached song. */
  active?: boolean;
}) {
  const [post, setPost] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [likersOpen, setLikersOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUser, setShareUser] = useState("");
  const [sharing, setSharing] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editMode, setEditMode] = useState<"caption" | "alt">("caption");
  const [editCaption, setEditCaption] = useState("");
  const [editBusy, setEditBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [collections, setCollections] = useState<SaveCollection[]>([]);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [heartBurst, setHeartBurst] = useState(false);
  const lastTap = useRef(0);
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
    if (next) haptics.tap();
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
    haptics.tap();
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

  function postShareUrl() {
    return Linking.createURL(`/p/${post.id}`);
  }

  async function systemShare() {
    try {
      await Share.share({
        message: post.caption
          ? `${post.caption}\n${postShareUrl()}`
          : postShareUrl(),
        url: postShareUrl(),
      });
    } catch {
      /* dismissed */
    }
  }

  function openMenu() {
    const own = Boolean(post.isOwn);
    const pinned = Boolean(post.pinnedAt);
    const options = own
      ? [
          "Edit caption",
          "Edit alt text",
          pinned ? "Unpin from profile" : "Pin to profile",
          "Share…",
          "Save to collection",
          "Archive",
          "Delete",
          "Cancel",
        ]
      : [
          "Share…",
          "Save to collection",
          "See fewer posts like this",
          "Not interested",
          "Report",
          ...(author ? [`Unfollow @${author.username}`] : []),
          "Cancel",
        ];
    const cancelButtonIndex = options.length - 1;
    const destructiveButtonIndex = own
      ? options.indexOf("Delete")
      : options.indexOf("Report");

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options,
          cancelButtonIndex,
          destructiveButtonIndex,
        },
        (idx) => {
          void handleMenu(options[idx] ?? "");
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
        onPress: () => void handleMenu(label),
      })),
    );
  }

  async function handleMenu(label: string) {
    try {
      if (label === "Cancel" || !label) return;
      if (label === "Edit caption") {
        setEditMode("caption");
        setEditCaption(post.caption ?? "");
        setEditOpen(true);
        return;
      }
      if (label === "Edit alt text") {
        setEditMode("alt");
        setEditCaption(post.altText ?? "");
        setEditOpen(true);
        return;
      }
      if (label === "Pin to profile") {
        const next = await api.pinPost(post.id);
        sync({ ...post, ...next, pinnedAt: new Date().toISOString() });
        return;
      }
      if (label === "Unpin from profile") {
        const next = await api.unpinPost(post.id);
        sync({ ...post, ...next, pinnedAt: null });
        return;
      }
      if (label === "See fewer posts like this") {
        await api.submitFeedFeedback({
          type: "SEE_FEWER",
          postId: post.id,
          authorId: author?.id,
        });
        Alert.alert("Got it", "We’ll show fewer posts like this.");
        onRemoved?.(post.id);
        return;
      }
      if (label === "Not interested") {
        await api.submitFeedFeedback({
          type: "NOT_INTERESTED",
          postId: post.id,
          authorId: author?.id,
        });
        Alert.alert("Got it", "Thanks for the feedback.");
        onRemoved?.(post.id);
        return;
      }
      if (label === "Share…") {
        Alert.alert("Share", undefined, [
          { text: "System share", onPress: () => void systemShare() },
          { text: "Send in DM", onPress: () => setShareOpen(true) },
          { text: "Cancel", style: "cancel" },
        ]);
        return;
      }
      if (label === "Save to collection") {
        const data = await api.listCollections();
        setCollections(data.collections);
        setCollectionsOpen(true);
        return;
      }
      if (label === "Report") {
        setReportOpen(true);
        return;
      }
      if (label === "Archive") {
        await api.archivePost(post.id);
        onRemoved?.(post.id);
        return;
      }
      if (label === "Delete") {
        await api.deletePost(post.id);
        onRemoved?.(post.id);
        return;
      }
      if (label.startsWith("Unfollow") && author) {
        await api.unfollow(author.username);
      }
    } catch (err) {
      Alert.alert(
        "Action failed",
        err instanceof ApiError ? err.message : "Try again",
      );
    }
  }

  async function submitEdit() {
    setEditBusy(true);
    try {
      if (editMode === "alt") {
        const next = await api.updatePost(post.id, {
          altText: editCaption.trim() || null,
        });
        sync({ ...post, ...next, altText: editCaption.trim() || null });
      } else {
        const next = await api.updatePost(post.id, {
          caption: editCaption.trim(),
        });
        sync({ ...post, ...next, caption: editCaption.trim() || null });
      }
      setEditOpen(false);
    } catch (err) {
      Alert.alert(
        "Could not update",
        err instanceof ApiError ? err.message : "Try again",
      );
    } finally {
      setEditBusy(false);
    }
  }

  async function saveToCollection(collectionId: string | null) {
    try {
      if (post.savedByViewer) {
        await api.moveSavedPost(post.id, collectionId);
      } else {
        await api.savePost(post.id, collectionId);
      }
      sync({ ...post, savedByViewer: true });
      setCollectionsOpen(false);
      Alert.alert("Saved", collectionId ? "Added to collection." : "Saved.");
    } catch (err) {
      Alert.alert(
        "Could not save",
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
                {post.location ? (
                  <Link
                    href={{
                      pathname: "/place/[name]",
                      params: { name: post.location },
                    }}
                    asChild
                  >
                    <Pressable>
                      <Text style={styles.location} numberOfLines={1}>
                        {post.location}
                      </Text>
                    </Pressable>
                  </Link>
                ) : (
                  <Text style={styles.handle}>{formatTime(post.createdAt)}</Text>
                )}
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

      <Pressable
        onPress={() => {
          const now = Date.now();
          if (now - lastTap.current < 280) {
            lastTap.current = 0;
            if (!post.likedByViewer) void toggleLike();
            else haptics.tap();
            setHeartBurst(true);
            setTimeout(() => setHeartBurst(false), 700);
          } else {
            lastTap.current = now;
          }
        }}
      >
        <PostMedia post={post} active={active} />
        {heartBurst ? (
          <View style={styles.burst} pointerEvents="none">
            <Ionicons name="heart" size={88} color="#fff" />
          </View>
        ) : null}
      </Pressable>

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

      {post.remixOfId ? (
        <Text style={styles.metaLine}>Remix · credit chain</Text>
      ) : null}
      {post.audioTitle && !post.audioUrl ? (
        <Text style={styles.metaLine}>♪ {post.audioTitle}</Text>
      ) : null}

      {post.caption ? (
        <RichCaption caption={post.caption} author={author?.username} />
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
              <Text style={styles.shareTitle}>Share to DM</Text>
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

      <Modal
        visible={editOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setEditOpen(false)}
      >
        <Pressable
          style={[styles.shareBackdrop, { justifyContent: "flex-end", padding: 0 }]}
          onPress={() => setEditOpen(false)}
        >
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.shareTitle}>
              {editMode === "alt" ? "Edit alt text" : "Edit caption"}
            </Text>
            <Field
              value={editCaption}
              onChangeText={setEditCaption}
              placeholder={
                editMode === "alt"
                  ? "Describe this media"
                  : "Caption"
              }
              multiline
              style={{ minHeight: 88, textAlignVertical: "top" }}
            />
            <Button
              label="Save"
              onPress={() => void submitEdit()}
              loading={editBusy}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={reportOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setReportOpen(false)}
      >
        <Pressable
          style={[styles.shareBackdrop, { justifyContent: "flex-end", padding: 0 }]}
          onPress={() => setReportOpen(false)}
        >
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.shareTitle}>Report post</Text>
            {REPORT_REASONS.map((r) => (
              <Pressable
                key={r.id}
                style={styles.sheetRow}
                onPress={() => {
                  void api
                    .reportContent({
                      targetType: post.isReel ? "REEL" : "POST",
                      targetId: post.id,
                      reason: r.id,
                    })
                    .then(() => {
                      setReportOpen(false);
                      Alert.alert("Thanks", "Report submitted.");
                    })
                    .catch((err) =>
                      Alert.alert(
                        "Report failed",
                        err instanceof ApiError ? err.message : "Try again",
                      ),
                    );
                }}
              >
                <Text style={styles.sheetRowText}>{r.label}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal
        visible={collectionsOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setCollectionsOpen(false)}
      >
        <Pressable
          style={[styles.shareBackdrop, { justifyContent: "flex-end", padding: 0 }]}
          onPress={() => setCollectionsOpen(false)}
        >
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.shareTitle}>Save to</Text>
            <Pressable
              style={styles.sheetRow}
              onPress={() => void saveToCollection(null)}
            >
              <Text style={styles.sheetRowText}>All saved</Text>
            </Pressable>
            {collections.map((c) => (
              <Pressable
                key={c.id}
                style={styles.sheetRow}
                onPress={() => void saveToCollection(c.id)}
              >
                <Text style={styles.sheetRowText}>
                  {c.name} · {c.postsCount}
                </Text>
              </Pressable>
            ))}
            <Field
              value={newCollectionName}
              onChangeText={setNewCollectionName}
              placeholder="New collection name"
              style={{ marginTop: 8 }}
            />
            <Button
              label="Create & save"
              variant="secondary"
              size="sm"
              disabled={!newCollectionName.trim()}
              onPress={() => {
                const n = newCollectionName.trim();
                if (!n) return;
                void api.createCollection(n).then((c) => {
                  setCollections((prev) => [c, ...prev]);
                  setNewCollectionName("");
                  return saveToCollection(c.id);
                });
              }}
            />
          </Pressable>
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
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.lg,
    paddingVertical: 12,
  },
  author: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  name: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
    letterSpacing: -0.1,
  },
  handle: { fontSize: 11, color: colors.muted, marginTop: 1 },
  location: {
    fontSize: 11,
    color: colors.accent,
    marginTop: 1,
    fontWeight: "600",
    maxWidth: 200,
  },
  metaLine: {
    paddingHorizontal: space.lg,
    marginTop: 4,
    fontSize: 13,
    color: colors.muted,
    fontWeight: "500",
  },
  moreBtn: { padding: 4 },
  mediaWrap: { width: "100%", backgroundColor: colors.black },
  burst: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  dots: {
    position: "absolute",
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  dotActive: { backgroundColor: "#fff" },
  counter: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  counterText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingTop: 10,
  },
  action: { paddingHorizontal: 8, paddingVertical: 4 },
  save: { marginLeft: "auto" },
  likes: {
    paddingHorizontal: space.lg,
    marginTop: 6,
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  caption: {
    paddingHorizontal: space.lg,
    paddingTop: 6,
    fontSize: 14,
    color: colors.text,
    lineHeight: 20,
  },
  captionUser: { fontWeight: "700" },
  viewComments: {
    paddingHorizontal: space.lg,
    paddingTop: 6,
    fontSize: 14,
    color: colors.muted,
  },
  time: {
    paddingHorizontal: space.lg,
    paddingTop: 6,
    paddingBottom: 14,
    fontSize: 11,
    color: colors.muted,
    letterSpacing: 0.2,
  },
  shareBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "center",
    padding: space.xl,
  },
  shareCardWrap: { width: "100%" },
  shareCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: space.xl,
    gap: 12,
  },
  shareTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space.lg,
    paddingBottom: space.xl,
    marginTop: "auto" as unknown as number,
    gap: 8,
    width: "100%",
  },
  sheetRow: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  sheetRowText: { fontSize: 15, color: colors.text, fontWeight: "500" },
});
