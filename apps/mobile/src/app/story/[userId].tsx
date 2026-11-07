import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { StoryItem, StorySticker, StoryTrayGroup } from "@/lib/types";
import { STORY_RATIO, storyCaptionText } from "@/lib/media-aspect";
import { useAutoMusic } from "@/lib/music-player";
import { makeStyles } from "@/providers/theme-provider";
import { MusicChip } from "@/components/music-chip";
import { PeopleSheet } from "@/components/people-sheet";
import { Loading } from "@/components/ui";
import { ActionSheet } from "@/components/bottom-sheet";

export default function StoryViewerScreen() {
  const styles = useStyles();
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const [groups, setGroups] = useState<StoryTrayGroup[]>([]);
  const [itemIdx, setItemIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [local, setLocal] = useState<Record<string, StoryItem>>({});
  const [sheet, setSheet] = useState<"viewers" | "likes" | null>(null);
  const [likeBusy, setLikeBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [replyFocused, setReplyFocused] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [shareUsername, setShareUsername] = useState("");
  const [shareBusy, setShareBusy] = useState(false);

  useEffect(() => {
    void api
      .storiesTray()
      .then(setGroups)
      .finally(() => setLoading(false));
  }, []);

  const group = useMemo(
    () => groups.find((g) => g.user.id === userId),
    [groups, userId],
  );
  const baseItem = group?.items[itemIdx];
  const item = baseItem ? (local[baseItem.id] ?? baseItem) : undefined;
  const isVideo = item?.mediaType === "VIDEO";
  const media = item ? mediaUrl(item.imageUrl) : null;
  const paused =
    sheet !== null ||
    replyFocused ||
    reply.trim().length > 0 ||
    shareOpen ||
    moreOpen;
  const storyMusic = item?.stickers?.find(
    (s): s is Extract<StorySticker, { type: "music" }> => s.type === "music",
  );
  // Song plays while this story is shown; switches on next, stops on close.
  const captionText = storyCaptionText(item?.caption, storyMusic?.title);
  const song = useAutoMusic(
    `story:${item?.id ?? "none"}`,
    storyMusic?.url ?? null,
    Boolean(item) && !paused,
  );

  const patchItem = useCallback(
    (id: string, patch: Partial<StoryItem>) => {
      setLocal((prev) => {
        const cur =
          prev[id] ??
          groups.flatMap((g) => g.items).find((s) => s.id === id);
        if (!cur) return prev;
        return { ...prev, [id]: { ...cur, ...patch } };
      });
    },
    [groups],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  }, []);

  const player = useVideoPlayer(isVideo && media ? media : null, (p) => {
    p.loop = false;
    p.muted = true;
    try {
      p.play();
    } catch {
      /* story still advances on a timer if video cannot play */
    }
  });

  useEffect(() => {
    setReply("");
  }, [item?.id]);

  useEffect(() => {
    if (!item || paused) return;
    void api.viewStory(item.id).catch(() => undefined);

    if (isVideo) {
      try {
        const sub = player.addListener("playToEnd", () => {
          if (!group) return;
          if (itemIdx < group.items.length - 1) setItemIdx((i) => i + 1);
          else router.back();
        });
        return () => sub.remove();
      } catch {
        /* fall through to the timed advance */
      }
    }

    const t = setTimeout(() => {
      if (!group) return;
      if (itemIdx < group.items.length - 1) setItemIdx((i) => i + 1);
      else router.back();
    }, 5000);
    return () => clearTimeout(t);
  }, [item?.id, itemIdx, group, isVideo, player, paused]);

  const loadViewers = useCallback(
    () => api.storyViewers(item!.id),
    [item?.id],
  );
  const loadLikers = useCallback(
    () => api.storyLikers(item!.id),
    [item?.id],
  );

  async function toggleLike() {
    if (!item || item.isOwn || likeBusy) return;
    setLikeBusy(true);
    const next = !item.likedByViewer;
    patchItem(item.id, {
      likedByViewer: next,
      likesCount: Math.max(0, (item.likesCount ?? 0) + (next ? 1 : -1)),
    });
    try {
      const res = next
        ? await api.likeStory(item.id)
        : await api.unlikeStory(item.id);
      patchItem(item.id, {
        likedByViewer: res.liked,
        likesCount: res.likesCount,
      });
    } catch {
      patchItem(item.id, {
        likedByViewer: item.likedByViewer,
        likesCount: item.likesCount,
      });
    } finally {
      setLikeBusy(false);
    }
  }

  async function sendReply() {
    if (!item || item.isOwn || replyBusy) return;
    const text = reply.trim();
    if (!text) return;
    setReplyBusy(true);
    try {
      await api.replyToStory(item.id, text);
      setReply("");
      setReplyFocused(false);
      showToast("Reply sent");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not send reply");
    } finally {
      setReplyBusy(false);
    }
  }

  async function muteStories() {
    if (!group || actionBusy) return;
    setActionBusy(true);
    try {
      await api.muteUser(group.user.username, { muteStories: true });
      showToast(`Muted @${group.user.username}'s stories`);
      router.back();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not mute");
    } finally {
      setActionBusy(false);
    }
  }

  async function shareToStory() {
    if (!item || item.isOwn || actionBusy) return;
    setActionBusy(true);
    try {
      await api.reshareStory(item.id);
      showToast("Added to your story");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not share");
    } finally {
      setActionBusy(false);
    }
  }

  function openSendSheet() {
    setShareUsername("");
    setShareOpen(true);
  }

  async function confirmSendStory() {
    if (!item || shareBusy) return;
    const u = shareUsername.trim().replace(/^@/, "").toLowerCase();
    if (!u) return;
    setShareBusy(true);
    try {
      await api.shareStory({ storyId: item.id, usernames: [u] });
      setShareOpen(false);
      showToast("Sent");
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Could not send");
    } finally {
      setShareBusy(false);
    }
  }

  function openMore() {
    if (!group || !item || item.isOwn) return;
    setMoreOpen(true);
  }

  if (loading) return <Loading />;
  if (!group || !item || !media) {
    return (
      <SafeAreaView style={styles.screen}>
        <Pressable onPress={() => router.back()} style={styles.close}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
        <Text style={styles.empty}>No stories</Text>
      </SafeAreaView>
    );
  }

  const viewsLabel =
    typeof item.viewsCount === "number"
      ? `${item.viewsCount} ${item.viewsCount === 1 ? "view" : "views"}`
      : "Views";
  const likesLabel =
    typeof item.likesCount === "number" && item.likesCount > 0
      ? `${item.likesCount} ${item.likesCount === 1 ? "like" : "likes"}`
      : null;

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.top}>
        <View style={styles.bars}>
          {group.items.map((s, i) => (
            <View key={s.id} style={styles.barTrack}>
              <View
                style={[
                  styles.barFill,
                  { width: i <= itemIdx ? "100%" : "0%" },
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.meta}>
          <Text style={styles.user}>@{group.user.username}</Text>
          <View style={styles.metaActions}>
            {!item.isOwn ? (
              <Pressable onPress={openMore} hitSlop={10}>
                <Ionicons name="ellipsis-horizontal" size={22} color="#fff" />
              </Pressable>
            ) : null}
            <Pressable onPress={() => router.back()} hitSlop={10}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
      <Pressable
        style={[StyleSheet.absoluteFill, styles.stage]}
        onPress={(e) => {
          if (paused) return;
          const x = e.nativeEvent.locationX;
          if (x < 120) {
            if (itemIdx > 0) setItemIdx((i) => i - 1);
          } else if (itemIdx < group.items.length - 1) {
            setItemIdx((i) => i + 1);
          } else {
            router.back();
          }
        }}
      >
        {isVideo ? (
          <VideoView
            player={player}
            style={styles.image}
            contentFit="cover"
            nativeControls={false}
          />
        ) : (
          <Image
            source={{ uri: media }}
            style={styles.image}
            contentFit="cover"
            transition={150}
          />
        )}
      </Pressable>
      {storyMusic ? (
        <MusicChip
          position="top"
          title={storyMusic.title}
          soundOn={song.soundOn}
          playing={song.playing}
          onToggleSound={song.toggleSound}
        />
      ) : null}
      {captionText ? (
        <Text style={styles.caption}>{captionText}</Text>
      ) : null}

      <SafeAreaView style={styles.footer} edges={["bottom"]}>
        {item.isOwn ? (
          <View style={styles.ownerRow}>
            <Pressable onPress={() => setSheet("viewers")}>
              <Text style={styles.stat}>{viewsLabel}</Text>
            </Pressable>
            {likesLabel ? (
              <Pressable onPress={() => setSheet("likes")}>
                <Text style={styles.stat}>{likesLabel}</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={openSendSheet} style={styles.sendOwn}>
              <Ionicons name="paper-plane-outline" size={22} color="#fff" />
            </Pressable>
            <Pressable
              onPress={() => {
                void api.deleteStory(item.id).then(() => router.back());
              }}
            >
              <Text style={styles.delete}>Delete</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.replyRow}>
            <TextInput
              value={reply}
              onChangeText={setReply}
              onFocus={() => setReplyFocused(true)}
              onBlur={() => setReplyFocused(false)}
              placeholder={`Reply to @${group.user.username}…`}
              placeholderTextColor="rgba(255,255,255,0.5)"
              style={styles.replyInput}
              maxLength={2200}
              returnKeyType="send"
              onSubmitEditing={() => void sendReply()}
            />
            {reply.trim() ? (
              <Pressable
                onPress={() => void sendReply()}
                disabled={replyBusy}
                style={styles.sendReply}
              >
                <Text style={styles.sendReplyText}>
                  {replyBusy ? "…" : "Send"}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => void toggleLike()}
              disabled={likeBusy}
              hitSlop={12}
              style={styles.iconBtn}
            >
              <Ionicons
                name={item.likedByViewer ? "heart" : "heart-outline"}
                size={28}
                color={item.likedByViewer ? "#ff3040" : "#fff"}
              />
            </Pressable>
            <Pressable onPress={openSendSheet} hitSlop={12} style={styles.iconBtn}>
              <Ionicons name="paper-plane-outline" size={26} color="#fff" />
            </Pressable>
          </View>
        )}
      </SafeAreaView>

      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <ActionSheet
        visible={moreOpen}
        onClose={() => setMoreOpen(false)}
        actions={[
          { label: "Share to your story", icon: "add-circle-outline", onPress: () => void shareToStory() },
          { label: "Send to…", icon: "paper-plane-outline", onPress: openSendSheet },
          {
            label: `Mute @${group.user.username}'s stories`,
            icon: "volume-mute-outline",
            destructive: true,
            onPress: () => void muteStories(),
          },
        ]}
      />
      {shareOpen ? (
        <View style={styles.shareOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setShareOpen(false)}
          />
          <View style={styles.shareCard}>
            <Text style={styles.shareTitle}>Send story</Text>
            <TextInput
              value={shareUsername}
              onChangeText={setShareUsername}
              placeholder="Username"
              placeholderTextColor="#888"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.shareInput}
              onSubmitEditing={() => void confirmSendStory()}
            />
            <View style={styles.shareActions}>
              <Pressable onPress={() => setShareOpen(false)}>
                <Text style={styles.shareCancel}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void confirmSendStory()}
                disabled={shareBusy || !shareUsername.trim()}
              >
                <Text style={styles.shareSend}>
                  {shareBusy ? "Sending…" : "Send"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      <PeopleSheet
        visible={sheet === "viewers"}
        title="Views"
        onClose={() => setSheet(null)}
        load={loadViewers}
      />
      <PeopleSheet
        visible={sheet === "likes"}
        title="Likes"
        onClose={() => setSheet(null)}
        load={loadLikers}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: "#000" },
    top: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2 },
    bars: { flexDirection: "row", gap: 4, paddingHorizontal: 12, paddingTop: 8 },
    barTrack: {
      flex: 1,
      height: 2,
      borderRadius: 1,
      backgroundColor: "rgba(255,255,255,0.3)",
      overflow: "hidden",
    },
    barFill: { height: "100%", backgroundColor: "#fff" },
    meta: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    metaActions: { flexDirection: "row", alignItems: "center", gap: 14 },
    user: { color: "#fff", fontWeight: "600" },
    close: { padding: 16 },
    closeText: { color: "#fff", fontSize: 18 },
    // Always a full-height 9:16 frame, cover-filled (sides crop on tall phones).
    stage: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
    image: { height: "100%", aspectRatio: STORY_RATIO, backgroundColor: "#111" },
    caption: {
      position: "absolute",
      bottom: 108,
      left: 16,
      right: 16,
      color: "#fff",
      textAlign: "center",
    },
    footer: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      zIndex: 2,
      paddingHorizontal: 12,
      paddingBottom: 8,
    },
    ownerRow: {
      flexDirection: "row",
      gap: 16,
      alignItems: "center",
    },
    stat: { color: "#fff", fontWeight: "700", fontSize: 15 },
    sendOwn: { marginLeft: "auto" },
    delete: { color: "rgba(255,255,255,0.8)", fontSize: 14 },
    replyRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    replyInput: {
      flex: 1,
      height: 42,
      borderRadius: 21,
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.35)",
      paddingHorizontal: 16,
      color: "#fff",
      fontSize: 15,
    },
    sendReply: { paddingHorizontal: 4 },
    sendReplyText: { color: "#fff", fontWeight: "700", fontSize: 15 },
    iconBtn: { padding: 4 },
    empty: { color: "#fff", textAlign: "center", marginTop: 80 },
    toast: {
      position: "absolute",
      bottom: 100,
      alignSelf: "center",
      backgroundColor: "rgba(255,255,255,0.95)",
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 10,
      zIndex: 5,
    },
    toastText: { color: "#000", fontWeight: "600", fontSize: 13 },
    shareOverlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 10,
      justifyContent: "center",
      padding: 24,
      backgroundColor: "rgba(0,0,0,0.55)",
    },
    shareCard: {
      backgroundColor: "#fff",
      borderRadius: 16,
      padding: 16,
      gap: 12,
    },
    shareTitle: { fontSize: 16, fontWeight: "700", color: "#111" },
    shareInput: {
      borderWidth: 1,
      borderColor: "#ddd",
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
      color: "#111",
    },
    shareActions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 20,
    },
    shareCancel: { color: "#666", fontWeight: "600", fontSize: 15 },
    shareSend: { color: colors.accent, fontWeight: "700", fontSize: 15 },
  }),
);
