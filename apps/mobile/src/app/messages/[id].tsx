import { useEffect, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { ApiError, api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import {
  CacheTTL,
  MsgKeys,
  cachePeek,
  cacheSet,
  ensureCacheHydrated,
} from "@/lib/query-cache";
import { getExpoAv } from "@/lib/safe-native";
import { getRealtimeSocket, onRealtime } from "@/lib/socket";
import type { ChatMessage, ConversationThread, GifItem } from "@/lib/types";
import { radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { useAuth } from "@/providers/auth-provider";
import { Button, Empty, Field, Loading } from "@/components/ui";
import { toast } from "@/lib/toast";
import { haptics } from "@/lib/haptics";
import { BottomSheet } from "@/components/bottom-sheet";
import {
  RecipientPicker,
  type Recipient,
} from "@/components/recipient-picker";
import { SnapViewer, type OpenedSnap } from "@/components/snap-viewer";

const MAX_CACHED = 400;

const NOT_FORWARDABLE = new Set(["SNAP", "SYSTEM", "CALL"]);

type SoundHandle = {
  unloadAsync: () => Promise<unknown>;
  setOnPlaybackStatusUpdate: (
    cb: (status: { isLoaded: boolean; didJustFinish?: boolean }) => void,
  ) => void;
};

type RecordingHandle = {
  stopAndUnloadAsync: () => Promise<unknown>;
  getURI: () => string | null;
};

function persistThread(thread: ConversationThread) {
  const messages =
    thread.messages.length > MAX_CACHED
      ? thread.messages.slice(thread.messages.length - MAX_CACHED)
      : thread.messages;
  cacheSet(
    MsgKeys.thread(thread.id),
    { ...thread, messages },
    CacheTTL.conversation,
  );
}

export default function ConversationScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [thread, setThread] = useState<ConversationThread | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reactFor, setReactFor] = useState<string | null>(null);
  const [forwardId, setForwardId] = useState<string | null>(null);
  const [forwardBusy, setForwardBusy] = useState(false);
  const [openedSnap, setOpenedSnap] = useState<OpenedSnap | null>(null);
  const [openingSnapId, setOpeningSnapId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [gifOpen, setGifOpen] = useState(false);
  const [gifQ, setGifQ] = useState("happy");
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [recording, setRecording] = useState(false);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const voicePlayer = useRef<SoundHandle | null>(null);
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [peerTyping, setPeerTyping] = useState(false);
  const listRef = useRef<FlatList>(null);
  const idRef = useRef(id);
  const recorder = useRef<RecordingHandle | null>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingSent = useRef(false);

  useEffect(() => {
    idRef.current = id;
  }, [id]);

  useEffect(() => {
    void (async () => {
      if (!id) return;
      await ensureCacheHydrated();
      const warm = cachePeek<ConversationThread>(MsgKeys.thread(id));
      if (warm) {
        setThread(warm);
        setLoading(false);
      } else {
        setThread(null);
        setLoading(true);
      }
      try {
        const data = await api.getConversation(id);
        setThread((prev) => {
          if (!prev || prev.id !== data.id) {
            persistThread(data);
            return data;
          }
          const serverIds = new Set(data.messages.map((m) => m.id));
          const oldest = data.messages[0]?.createdAt;
          const older = oldest
            ? prev.messages.filter(
                (m) =>
                  !serverIds.has(m.id) &&
                  new Date(m.createdAt).getTime() <
                    new Date(oldest).getTime(),
              )
            : [];
          const merged = { ...data, messages: [...older, ...data.messages] };
          persistThread(merged);
          return merged;
        });
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  useEffect(() => {
    void getRealtimeSocket();

    const onNew = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        message?: ChatMessage;
      };
      if (!payload?.message || !payload.conversationId) return;
      if (payload.conversationId !== idRef.current) return;
      setThread((prev) => {
        if (!prev) return prev;
        if (prev.messages.some((m) => m.id === payload.message!.id)) return prev;
        const next = {
          ...prev,
          messages: [...prev.messages, payload.message!],
        };
        persistThread(next);
        return next;
      });
      requestAnimationFrame(() =>
        listRef.current?.scrollToEnd({ animated: true }),
      );
    };

    const onTyping = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        userId?: string;
        typing?: boolean;
      };
      if (!payload?.conversationId || payload.conversationId !== idRef.current)
        return;
      if (payload.userId === user?.id) return;
      setPeerTyping(Boolean(payload.typing));
    };

    const onReaction = (...args: unknown[]) => {
      const payload = args[0] as {
        messageId?: string;
        userId?: string;
        emoji?: string | null;
      };
      if (!payload?.messageId || !payload.userId) return;
      setThread((prev) => {
        if (!prev) return prev;
        const next = {
          ...prev,
          messages: prev.messages.map((m) => {
            if (m.id !== payload.messageId) return m;
            const without = (m.reactions ?? []).filter(
              (r) => r.userId !== payload.userId,
            );
            const reactions =
              payload.emoji == null
                ? without
                : [
                    ...without,
                    {
                      emoji: payload.emoji,
                      userId: payload.userId!,
                      username: "",
                      avatarUrl: null,
                      isOwn: payload.userId === user?.id,
                    },
                  ];
            return { ...m, reactions };
          }),
        };
        persistThread(next);
        return next;
      });
    };

    const onUpdated = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        message?: ChatMessage;
      };
      if (!payload?.message || payload.conversationId !== idRef.current) return;
      const patch = payload.message;
      setThread((prev) => {
        if (!prev) return prev;
        const next = {
          ...prev,
          messages: prev.messages.map((m) =>
            m.id === patch.id
              ? { ...m, ...patch, isOwn: patch.senderId === user?.id }
              : m,
          ),
        };
        persistThread(next);
        return next;
      });
    };

    const offNew = onRealtime("message:new", onNew);
    const offTyping = onRealtime("typing", onTyping);
    const offReaction = onRealtime("message:reaction", onReaction);
    const offUpdated = onRealtime("message:updated", onUpdated);
    const offConnect = onRealtime("connect", () => {
      if (!idRef.current) return;
      void api.getConversation(idRef.current).then((data) => {
        setThread(data);
        persistThread(data);
      });
    });
    return () => {
      offNew();
      offTyping();
      offReaction();
      offUpdated();
      offConnect();
    };
  }, [user?.id]);

  function appendMessage(msg: ChatMessage) {
    setThread((prev) => {
      if (!prev) return prev;
      if (prev.messages.some((m) => m.id === msg.id)) return prev;
      const next = { ...prev, messages: [...prev.messages, msg] };
      persistThread(next);
      return next;
    });
    requestAnimationFrame(() =>
      listRef.current?.scrollToEnd({ animated: true }),
    );
  }

  function onComposerChange(next: string) {
    setText(next);
    if (!id) return;
    if (typingTimer.current) clearTimeout(typingTimer.current);
    if (next.trim() && !typingSent.current) {
      typingSent.current = true;
      void api.sendTyping(id, true).catch(() => undefined);
    }
    typingTimer.current = setTimeout(() => {
      typingSent.current = false;
      void api.sendTyping(id, false).catch(() => undefined);
    }, 1200);
  }

  async function send() {
    const value = text.trim();
    if (!value || !id || busy) return;
    setBusy(true);
    setText("");
    typingSent.current = false;
    void api.sendTyping(id, false).catch(() => undefined);
    try {
      appendMessage(await api.sendInConversation(id, value));
      haptics.tap();
    } catch {
      // Don't lose what they typed.
      setText((cur) => cur || value);
      haptics.error();
      toast.error("Message not sent. Tap send to retry.");
    } finally {
      setBusy(false);
    }
  }

  async function react(messageId: string, emoji: string) {
    try {
      await api.reactToMessage(messageId, emoji);
      // optimistic: wait for socket or refetch
      if (id) {
        const data = await api.getConversation(id);
        setThread(data);
        persistThread(data);
      }
    } catch {
      toast.error("Could not add reaction.");
    }
  }

  function markSnapOpened(messageId: string) {
    setThread((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        messages: prev.messages.map((m) =>
          m.id === messageId
            ? {
                ...m,
                snap: {
                  durationMs: m.snap?.durationMs ?? 5000,
                  openedAt: new Date().toISOString(),
                },
              }
            : m,
        ),
      };
      persistThread(next);
      return next;
    });
  }

  async function openSnap(messageId: string) {
    if (openingSnapId) return;
    setOpeningSnapId(messageId);
    try {
      const snap = await api.openSnap(messageId);
      markSnapOpened(messageId);
      haptics.tap();
      setOpenedSnap(snap);
    } catch (err) {
      // 410: already opened (e.g. on another device).
      if (err instanceof ApiError && err.status === 410) markSnapOpened(messageId);
      toast.error(err instanceof ApiError ? err.message : "Couldn't open snap.");
    } finally {
      setOpeningSnapId(null);
    }
  }

  async function forward(recipients: Recipient[]) {
    if (!forwardId || forwardBusy) return;
    setForwardBusy(true);
    try {
      const res = await api.forwardMessages({
        messageIds: [forwardId],
        conversationIds: recipients
          .map((r) => r.conversationId)
          .filter((c): c is string => Boolean(c)),
        usernames: recipients
          .filter((r) => !r.conversationId && r.username)
          .map((r) => r.username!),
      });
      setForwardId(null);
      haptics.success();
      if (res.failed > 0) {
        toast.error(`Forwarded to ${res.forwarded}, ${res.failed} failed.`);
      } else {
        toast.success(
          res.forwarded === 1 ? "Forwarded" : `Forwarded to ${res.forwarded} chats`,
        );
      }
    } catch (err) {
      haptics.error();
      toast.error(err instanceof ApiError ? err.message : "Couldn't forward.");
    } finally {
      setForwardBusy(false);
    }
  }

  async function sendGif(gif: GifItem) {
    if (!id || busy) return;
    setBusy(true);
    setGifOpen(false);
    try {
      appendMessage(
        await api.sendInConversation(id, {
          type: "GIF",
          mediaUrl: gif.url,
          text: "",
        }),
      );
    } finally {
      setBusy(false);
    }
  }

  async function toggleVoice() {
    if (!id) return;
    if (recording && recorder.current) {
      setRecording(false);
      try {
        await recorder.current.stopAndUnloadAsync();
        const uri = recorder.current.getURI();
        recorder.current = null;
        if (!uri) return;
        setBusy(true);
        const uploaded = await api.uploadMessageMedia(id, {
          uri,
          name: "voice.m4a",
          type: "audio/m4a",
        });
        appendMessage(
          await api.sendInConversation(id, {
            type: "VOICE",
            mediaUrl: uploaded.url,
          }),
        );
      } catch {
        toast.error("Could not send voice note.");
      } finally {
        setBusy(false);
      }
      return;
    }
    const av = await getExpoAv();
    if (!av) {
      toast.error("Recording needs a development build (not Expo Go).");
      return;
    }
    try {
      const perm = await av.Audio.requestPermissionsAsync();
      if (!perm.granted) {
        toast.error("Allow mic access for voice notes.");
        return;
      }
      await av.Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const rec = new av.Audio.Recording();
      await rec.prepareToRecordAsync(
        av.Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );
      await rec.startAsync();
      recorder.current = rec as RecordingHandle;
      setRecording(true);
    } catch {
      toast.error("Could not start recording.");
    }
  }

  async function playVoice(messageId: string, url: string) {
    const av = await getExpoAv();
    if (!av) {
      toast.error("Voice playback needs a development build (not Expo Go).");
      return;
    }
    try {
      if (voicePlayer.current) {
        await voicePlayer.current.unloadAsync();
        voicePlayer.current = null;
      }
      if (playingVoiceId === messageId) {
        setPlayingVoiceId(null);
        return;
      }
      await av.Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });
      const { sound } = await av.Audio.Sound.createAsync(
        { uri: mediaUrl(url) },
        { shouldPlay: true },
      );
      voicePlayer.current = sound;
      setPlayingVoiceId(messageId);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          setPlayingVoiceId(null);
          void sound.unloadAsync();
          if (voicePlayer.current === sound) voicePlayer.current = null;
        }
      });
    } catch {
      toast.error("Could not play this voice note.");
      setPlayingVoiceId(null);
    }
  }

  useEffect(() => {
    return () => {
      void voicePlayer.current?.unloadAsync();
    };
  }, []);

  async function startCall(kind: "AUDIO" | "VIDEO") {
    if (!id) return;
    try {
      const call = await api.startCall(id, kind);
      setActiveCallId(call.id);
      Alert.alert(
        kind === "VIDEO" ? "Video call" : "Audio call",
        "Call started. Full WebRTC media is on web; here you can end the session.",
        [
          {
            text: "End call",
            style: "destructive",
            onPress: () => {
              void api.endCall(id, call.id).then(() => setActiveCallId(null));
            },
          },
        ],
      );
    } catch {
      toast.error("Could not start the call.");
    }
  }

  useEffect(() => {
    if (!gifOpen) return;
    const t = setTimeout(() => {
      void api
        .searchGifs(gifQ.trim() || "happy")
        .then(setGifs)
        .catch(() => setGifs([]));
    }, 200);
    return () => clearTimeout(t);
  }, [gifOpen, gifQ]);

  if (loading || !thread) return <Loading />;

  const title =
    thread.kind === "GROUP"
      ? thread.title || "Group"
      : thread.otherUser?.fullName ||
        thread.otherUser?.username ||
        "Chat";

  const canReply =
    thread.status === "ACCEPTED" ||
    (thread.status === "REQUESTED" && thread.isRequester);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={88}
    >
      <Stack.Screen
        options={{
          title,
          headerRight: () =>
            canReply ? (
              <View style={styles.headerCalls}>
                <Pressable
                  onPress={() => void startCall("AUDIO")}
                  hitSlop={8}
                  style={{ marginRight: 14 }}
                >
                  <Ionicons name="call-outline" size={20} color={colors.text} />
                </Pressable>
                <Pressable
                  onPress={() => void startCall("VIDEO")}
                  hitSlop={8}
                  style={{ marginRight: 4 }}
                >
                  <Ionicons
                    name="videocam-outline"
                    size={22}
                    color={colors.text}
                  />
                </Pressable>
              </View>
            ) : null,
        }}
      />
      {activeCallId ? (
        <View style={styles.callBanner}>
          <Text style={styles.callBannerText}>Call in progress</Text>
          <Pressable
            onPress={() => {
              if (!id || !activeCallId) return;
              void api.endCall(id, activeCallId).then(() =>
                setActiveCallId(null),
              );
            }}
          >
            <Text style={styles.callEnd}>End</Text>
          </Pressable>
        </View>
      ) : null}
      <FlatList
        ref={listRef}
        data={thread.messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Empty title="Say hello" />}
        onContentSizeChange={() =>
          listRef.current?.scrollToEnd({ animated: false })
        }
        renderItem={({ item }: { item: ChatMessage }) => {
          const own = item.isOwn || item.senderId === user?.id;
          const media =
            item.mediaUrl &&
            (item.type === "IMAGE" || item.type === "GIF" || !item.type)
              ? mediaUrl(item.mediaUrl)
              : null;
          const isSnap = item.type === "SNAP";
          const snapOpened = Boolean(item.snap?.openedAt);
          const canOpenSnap = isSnap && !own && !snapOpened;
          return (
            <View style={[styles.bubbleWrap, own && styles.bubbleWrapOwn]}>
              <Pressable
                onPress={canOpenSnap ? () => void openSnap(item.id) : undefined}
                onLongPress={() => {
                  haptics.select();
                  setReactFor(item.id);
                }}
                delayLongPress={350}
                style={[
                  styles.bubble,
                  own ? styles.bubbleOwn : styles.bubblePeer,
                  media ? styles.bubbleMedia : null,
                ]}
              >
                {item.forwardedFromId ? (
                  <Text
                    style={[
                      styles.forwarded,
                      own && !media ? { color: "rgba(255,255,255,0.8)" } : null,
                    ]}
                  >
                    Forwarded
                  </Text>
                ) : null}
                {isSnap ? (
                  <View style={styles.snapRow}>
                    <Ionicons
                      name={snapOpened ? "square-outline" : "square"}
                      size={16}
                      color={own ? "#fff" : colors.accent}
                    />
                    <Text
                      style={[
                        styles.snapText,
                        own && { color: "#fff" },
                        snapOpened && { opacity: 0.7 },
                      ]}
                    >
                      {openingSnapId === item.id
                        ? "Opening…"
                        : snapOpened
                          ? "Opened"
                          : own
                            ? "Snap sent"
                            : "Tap to view snap"}
                    </Text>
                  </View>
                ) : null}
                {media ? (
                  <Image
                    source={{ uri: media }}
                    style={styles.media}
                    contentFit="cover"
                  />
                ) : null}
                {(item.type === "STORY_REPLY" || item.type === "STORY_SHARE") &&
                (item.sharedStory?.imageUrl || item.mediaUrl) ? (
                  <View style={styles.storyCard}>
                    <Image
                      source={{
                        uri: mediaUrl(
                          item.sharedStory?.imageUrl ?? item.mediaUrl!,
                        ),
                      }}
                      style={styles.storyThumb}
                      contentFit="cover"
                    />
                    <Text style={styles.storyBadge}>Story</Text>
                    <View style={styles.storyMeta}>
                      <Text style={styles.storyLabel}>
                        {item.type === "STORY_REPLY"
                          ? own
                            ? "You replied to their story"
                            : "Replied to your story"
                          : "Shared a story"}
                      </Text>
                    </View>
                  </View>
                ) : null}
                {item.type === "VOICE" && item.mediaUrl ? (
                  <Pressable
                    onPress={() => void playVoice(item.id, item.mediaUrl!)}
                    style={styles.voiceRow}
                  >
                    <Ionicons
                      name={
                        playingVoiceId === item.id
                          ? "pause-circle"
                          : "play-circle"
                      }
                      size={28}
                      color={own ? "#fff" : colors.accent}
                    />
                    <Text
                      style={[styles.bubbleText, own && { color: "#fff" }]}
                    >
                      {playingVoiceId === item.id
                        ? "Playing…"
                        : "Voice message"}
                    </Text>
                  </Pressable>
                ) : item.text ? (
                  <Text
                    style={[
                      styles.bubbleText,
                      own &&
                        item.type !== "STORY_REPLY" &&
                        item.type !== "STORY_SHARE"
                        ? { color: "#fff" }
                        : null,
                    ]}
                  >
                    {item.text}
                  </Text>
                ) : !media && item.type && !isSnap ? (
                  <Text style={[styles.bubbleText, own && { color: "#fff" }]}>
                    {item.type === "POST_SHARE"
                      ? "Shared a post"
                      : item.type === "STORY_SHARE"
                        ? "Shared a story"
                        : item.type === "STORY_REPLY"
                          ? own
                            ? "You replied to their story"
                            : "Replied to your story"
                          : ""}
                  </Text>
                ) : null}
                {item.reactions && item.reactions.length > 0 ? (
                  <View style={styles.reactionRow}>
                    {[...new Set(item.reactions.map((r) => r.emoji))].map(
                      (emoji) => (
                        <Text key={emoji} style={styles.reactionChip}>
                          {emoji}{" "}
                          {
                            item.reactions!.filter((r) => r.emoji === emoji)
                              .length
                          }
                        </Text>
                      ),
                    )}
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                onPress={() => setReactFor(item.id)}
                onLongPress={() => setReactFor(item.id)}
                accessibilityLabel="React to message"
                hitSlop={8}
                style={styles.reactHint}
              >
                <Ionicons
                  name="happy-outline"
                  size={16}
                  color={colors.muted}
                />
              </Pressable>
            </View>
          );
        }}
      />
      {peerTyping ? (
        <Text style={styles.typing}>typing…</Text>
      ) : null}
      {canReply ? (
        <View style={styles.composer}>
          {thread.kind !== "GROUP" && thread.otherUser ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/snap",
                  params: { to: thread.otherUser!.username },
                })
              }
              hitSlop={8}
              accessibilityLabel="Send a snap"
            >
              <Ionicons name="camera-outline" size={24} color={colors.text} />
            </Pressable>
          ) : null}
          <Pressable onPress={() => setGifOpen(true)} hitSlop={8}>
            <Ionicons name="happy-outline" size={24} color={colors.text} />
          </Pressable>
          <Pressable onPress={() => void toggleVoice()} hitSlop={8}>
            <Ionicons
              name={recording ? "stop-circle" : "mic-outline"}
              size={24}
              color={recording ? colors.accent : colors.text}
            />
          </Pressable>
          <Field
            value={text}
            onChangeText={onComposerChange}
            placeholder="Message…"
            style={{ flex: 1, height: 44 }}
          />
          <Button
            label="Send"
            onPress={() => void send()}
            loading={busy}
            disabled={!text.trim()}
          />
        </View>
      ) : thread?.status === "REQUESTED" && !thread.isRequester ? (
        <View style={styles.requestActions}>
          <Text style={styles.requestHint}>Message request</Text>
          <View style={styles.requestRow}>
            <Button
              label="Decline"
              variant="secondary"
              onPress={() =>
                void api.declineMessageRequest(thread.id).then(() => {
                  router.back();
                })
              }
            />
            <Button
              label="Accept"
              onPress={() =>
                void api
                  .acceptMessageRequest(thread.id)
                  .then(() => api.getConversation(thread.id))
                  .then((next) => {
                    setThread(next);
                    persistThread(next);
                  })
              }
            />
          </View>
        </View>
      ) : (
        <Text style={styles.requestHint}>
          Waiting for them to accept your request.
        </Text>
      )}

      <Modal visible={gifOpen} animationType="slide" transparent>
        <Pressable style={styles.gifBackdrop} onPress={() => setGifOpen(false)}>
          <Pressable style={styles.gifSheet} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.gifTitle}>GIFs</Text>
            <TextInput
              value={gifQ}
              onChangeText={setGifQ}
              placeholder="Search GIFs"
              placeholderTextColor={colors.muted}
              style={styles.gifInput}
              autoCapitalize="none"
            />
            <FlatList
              data={gifs}
              keyExtractor={(g) => g.id}
              numColumns={2}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 8, paddingBottom: 24 }}
              columnWrapperStyle={{ gap: 8 }}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.gifCell}
                  onPress={() => void sendGif(item)}
                >
                  <Image
                    source={{ uri: item.previewUrl || item.url }}
                    style={styles.gifThumb}
                    contentFit="cover"
                  />
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
      <BottomSheet visible={reactFor !== null} onClose={() => setReactFor(null)}>
        <View style={styles.reactRow}>
          {["❤️", "😂", "😮", "😢", "🔥", "👍"].map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => {
                const target = reactFor;
                setReactFor(null);
                haptics.tap();
                if (target) void react(target, emoji);
              }}
              style={({ pressed }) => [styles.reactBtn, pressed && { transform: [{ scale: 1.2 }] }]}
              accessibilityLabel={`React ${emoji}`}
            >
              <Text style={styles.reactEmoji}>{emoji}</Text>
            </Pressable>
          ))}
        </View>
        {(() => {
          const target = thread.messages.find((m) => m.id === reactFor);
          if (!target || NOT_FORWARDABLE.has(target.type ?? "TEXT")) return null;
          return (
            <Pressable
              onPress={() => {
                setReactFor(null);
                // Let the sheet close before the picker modal opens.
                setTimeout(() => setForwardId(target.id), 250);
              }}
              style={({ pressed }) => [styles.sheetAction, pressed && styles.sheetActionPressed]}
              accessibilityRole="button"
            >
              <Ionicons name="arrow-redo-outline" size={22} color={colors.text} />
              <Text style={styles.sheetActionText}>Forward</Text>
            </Pressable>
          );
        })()}
      </BottomSheet>
      <RecipientPicker
        visible={forwardId !== null}
        title="Forward to"
        actionLabel="Send"
        busy={forwardBusy}
        onClose={() => setForwardId(null)}
        onSubmit={(recipients) => void forward(recipients)}
      />
      <SnapViewer snap={openedSnap} onClose={() => setOpenedSnap(null)} />
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    reactRow: {
      flexDirection: "row",
      justifyContent: "space-around",
      paddingHorizontal: 12,
      paddingVertical: 16,
    },
    reactBtn: { padding: 6 },
    reactEmoji: { fontSize: 34 },
    sheetAction: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    sheetActionPressed: { backgroundColor: colors.hover },
    sheetActionText: { fontSize: 16, color: colors.text },
    forwarded: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.muted,
      marginBottom: 2,
    },
    snapRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    snapText: { fontSize: 15, fontWeight: "700", color: colors.text },
    screen: { flex: 1, backgroundColor: colors.bg },
    list: { padding: space.lg, paddingBottom: 12 },
    bubbleWrap: { marginBottom: 8, alignItems: "flex-start" },
    bubbleWrapOwn: { alignItems: "flex-end" },
    bubble: {
      maxWidth: "78%",
      borderRadius: 18,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    bubbleOwn: {
      backgroundColor: colors.accent,
      borderBottomRightRadius: 4,
    },
    bubblePeer: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderBottomLeftRadius: 4,
    },
    bubbleMedia: { padding: 4, overflow: "hidden" },
    voiceRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      minWidth: 140,
    },
    media: {
      width: 208,
      height: 260,
      borderRadius: 14,
      backgroundColor: colors.media,
    },
    storyCard: {
      width: 180,
      borderRadius: 12,
      overflow: "hidden",
      marginBottom: 6,
      backgroundColor: colors.soft,
    },
    storyThumb: { width: "100%", height: 200 },
    storyBadge: {
      position: "absolute",
      top: 8,
      left: 8,
      color: "#fff",
      fontSize: 10,
      fontWeight: "700",
      backgroundColor: "rgba(0,0,0,0.55)",
      overflow: "hidden",
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 10,
      textTransform: "uppercase",
    },
    storyMeta: { paddingHorizontal: 10, paddingVertical: 8 },
    storyLabel: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.muted,
    },
    bubbleText: { fontSize: 15, color: colors.text, lineHeight: 20 },
    reactionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4,
      marginTop: 6,
    },
    reactionChip: {
      fontSize: 12,
      backgroundColor: "rgba(0,0,0,0.08)",
      overflow: "hidden",
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 10,
    },
    reactHint: { padding: 4, alignSelf: "flex-end" },
    typing: {
      paddingHorizontal: space.lg,
      paddingBottom: 4,
      fontSize: 12,
      color: colors.muted,
      fontStyle: "italic",
    },
    composer: {
      flexDirection: "row",
      gap: 8,
      padding: space.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: "center",
    },
    headerCalls: { flexDirection: "row", alignItems: "center" },
    callBanner: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: space.lg,
      paddingVertical: 10,
      backgroundColor: colors.accentSoft,
    },
    callBannerText: { fontWeight: "600", color: colors.text },
    callEnd: { fontWeight: "700", color: colors.accent },
    gifBackdrop: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: "flex-end",
    },
    gifSheet: {
      maxHeight: "70%",
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      padding: space.lg,
    },
    gifTitle: { fontSize: 17, fontWeight: "700", color: colors.text, marginBottom: 10 },
    gifInput: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.sm,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      marginBottom: 12,
    },
    gifCell: { flex: 1, aspectRatio: 1, borderRadius: 8, overflow: "hidden" },
    gifThumb: { width: "100%", height: "100%" },
    requestHint: {
      padding: space.lg,
      textAlign: "center",
      color: colors.muted,
      fontSize: 13,
    },
    requestActions: {
      padding: space.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
      gap: 10,
    },
    requestRow: { flexDirection: "row", gap: 10, justifyContent: "center" },
  }),
);
