import { useCallback, useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { api, ApiError } from "@/lib/api";
import { trackLabel, type MusicTrack } from "@/lib/music-catalog";
import { useAutoMusic } from "@/lib/music-player";
import { haptics } from "@/lib/haptics";
import { toast } from "@/lib/toast";
import { fonts, radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { useAuth } from "@/providers/auth-provider";
import { Avatar, Button } from "@/components/ui";
import { BottomSheet } from "@/components/bottom-sheet";
import { MusicPicker } from "@/components/music-picker";

type NoteRow = Awaited<ReturnType<typeof api.notesTray>>[number];

const MAX = 60;

function hoursLeft(expiresAt: string) {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "Expiring";
  const h = Math.floor(ms / 3_600_000);
  return h >= 1 ? `${h}h left` : `${Math.max(1, Math.round(ms / 60_000))}m left`;
}

export function NotesTray() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [composing, setComposing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void api
      .notesTray()
      .then(setNotes)
      .catch(() => undefined);
  }, []);

  useEffect(() => refresh(), [refresh]);

  const mine = notes.find((n) => n.isOwn);
  const others = notes.filter((n) => !n.isOwn);
  const open = notes.find((n) => n.id === openId) ?? null;

  function patch(id: string, next: Partial<NoteRow>) {
    setNotes((rows) => rows.map((r) => (r.id === id ? { ...r, ...next } : r)));
  }

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <Pressable
          style={styles.item}
          onPress={() => (mine ? setOpenId(mine.id) : setComposing(true))}
          accessibilityRole="button"
          accessibilityLabel={mine ? "Your note" : "Leave a note"}
        >
          <NoteBubble
            text={mine?.text ?? "Share a thought…"}
            audioTitle={mine?.audioTitle}
            placeholder={!mine}
          />
          <View>
            <Avatar
              uri={user?.avatarUrl}
              name={user?.fullName || user?.username || "You"}
              size={58}
            />
            {!mine ? (
              <View style={styles.plus}>
                <Ionicons name="add" size={14} color={colors.accentInk} />
              </View>
            ) : null}
          </View>
          <Text style={styles.label} numberOfLines={1}>
            Your note
          </Text>
        </Pressable>

        {others.map((n) => (
          <Pressable
            key={n.id}
            style={styles.item}
            onPress={() => setOpenId(n.id)}
            accessibilityRole="button"
            accessibilityLabel={`Note from ${n.user.username}: ${n.text}`}
          >
            <NoteBubble text={n.text} audioTitle={n.audioTitle} />
            <Avatar uri={n.user.avatarUrl} name={n.user.username} size={58} />
            <Text style={styles.label} numberOfLines={1}>
              {n.user.username}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <NoteComposer
        visible={composing}
        onClose={() => setComposing(false)}
        onCreated={refresh}
      />

      <NoteSheet
        note={open}
        onClose={() => setOpenId(null)}
        onPatch={patch}
        onDeleted={() => {
          setOpenId(null);
          refresh();
        }}
        onNewNote={() => {
          setOpenId(null);
          setTimeout(() => setComposing(true), 220);
        }}
      />
    </View>
  );
}

function NoteBubble({
  text,
  audioTitle,
  placeholder,
}: {
  text: string;
  audioTitle?: string | null;
  placeholder?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.bubbleSlot}>
      <View style={styles.bubble}>
        {audioTitle ? (
          <View style={styles.bubbleMusic}>
            <Ionicons name="musical-notes" size={10} color={colors.accent} />
            <Text style={styles.bubbleMusicText} numberOfLines={1}>
              {audioTitle}
            </Text>
          </View>
        ) : null}
        <Text
          style={[styles.bubbleText, placeholder && styles.bubblePlaceholder]}
          numberOfLines={audioTitle ? 1 : 2}
        >
          {text}
        </Text>
      </View>
      <View style={styles.bubbleTail} />
    </View>
  );
}

function NoteComposer({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [text, setText] = useState("");
  const [track, setTrack] = useState<MusicTrack | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const value = text.trim();

  function close() {
    setPicking(false);
    onClose();
  }

  async function share() {
    if (!value || busy) return;
    setBusy(true);
    try {
      await api.createNote(value.slice(0, MAX), {
        audioTitle: track ? trackLabel(track) : undefined,
        audioUrl: track?.audioUrl ?? track?.previewUrl ?? undefined,
      });
      haptics.success();
      toast.success("Note shared");
      setText("");
      setTrack(null);
      onCreated();
      close();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't share note");
    } finally {
      setBusy(false);
    }
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      title={picking ? "Add music" : "New note"}
    >
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {picking ? (
          <MusicPicker
            value={track}
            onBack={() => setPicking(false)}
            onPick={(t) => {
              haptics.select();
              setTrack(t);
              setPicking(false);
            }}
          />
        ) : (
          <View style={styles.composer}>
            <Text style={styles.hint}>Friends you follow back see it for 24 hours.</Text>

            <View style={styles.composeBubble}>
              {track ? (
                <View style={styles.bubbleMusic}>
                  <Ionicons name="musical-notes" size={12} color={colors.accent} />
                  <Text style={styles.composeMusicText} numberOfLines={1}>
                    {trackLabel(track)}
                  </Text>
                </View>
              ) : null}
              <TextInput
                value={text}
                onChangeText={(v) => setText(v.slice(0, MAX))}
                maxLength={MAX}
                multiline
                placeholder="Share a thought…"
                placeholderTextColor={colors.muted}
                style={styles.composeInput}
                autoFocus
                submitBehavior="blurAndSubmit"
                onSubmitEditing={() => void share()}
              />
              <Text style={[styles.counter, text.length >= MAX && { color: colors.danger }]}>
                {text.length}/{MAX}
              </Text>
            </View>

            {track ? (
              <View style={styles.trackRow}>
                <View style={styles.trackArt}>
                  {track.artworkUrl ? (
                    <Image
                      source={{ uri: track.artworkUrl }}
                      style={StyleSheet.absoluteFill}
                      contentFit="cover"
                    />
                  ) : (
                    <Ionicons name="musical-note" size={16} color={colors.accent} />
                  )}
                </View>
                <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => setPicking(true)}>
                  <Text style={styles.trackTitle} numberOfLines={1}>
                    {track.title}
                  </Text>
                  <Text style={styles.trackArtist} numberOfLines={1}>
                    {track.artist} · Tap to change
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setTrack(null)}
                  hitSlop={10}
                  accessibilityLabel="Remove music"
                >
                  <Ionicons name="close" size={18} color={colors.muted} />
                </Pressable>
              </View>
            ) : (
              <Pressable
                onPress={() => setPicking(true)}
                style={({ pressed }) => [styles.addMusic, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <View style={styles.addMusicIcon}>
                  <Ionicons name="musical-notes" size={16} color={colors.accent} />
                </View>
                <Text style={styles.addMusicText}>Add music</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.muted} />
              </Pressable>
            )}

            <Button
              label={busy ? "Sharing…" : "Share"}
              onPress={() => void share()}
              disabled={!value}
              loading={busy}
              size="lg"
            />
          </View>
        )}
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}

function NoteSheet({
  note,
  onClose,
  onPatch,
  onDeleted,
  onNewNote,
}: {
  note: NoteRow | null;
  onClose: () => void;
  onPatch: (id: string, next: Partial<NoteRow>) => void;
  onDeleted: () => void;
  onNewNote: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [reply, setReply] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [replies, setReplies] = useState<
    Awaited<ReturnType<typeof api.noteReplies>>["items"] | null
  >(null);

  // Keep the last note rendered while the sheet animates closed.
  const [shown, setShown] = useState<NoteRow | null>(note);
  if (note && note !== shown) {
    if (note.id !== shown?.id) {
      setReply("");
      setReplies(null);
    }
    setShown(note);
  }

  const music = useAutoMusic(
    `note:${shown?.id ?? ""}`,
    shown?.audioUrl,
    Boolean(note && note.audioUrl),
  );

  if (!shown) return null;
  const n = shown;

  async function toggleLike() {
    if (likeBusy || n.isOwn) return;
    setLikeBusy(true);
    haptics.tap();
    const next = !n.likedByViewer;
    onPatch(n.id, {
      likedByViewer: next,
      likesCount: Math.max(0, n.likesCount + (next ? 1 : -1)),
    });
    try {
      const res = next ? await api.likeNote(n.id) : await api.unlikeNote(n.id);
      onPatch(n.id, { likedByViewer: res.liked, likesCount: res.likesCount });
    } catch {
      onPatch(n.id, { likedByViewer: !next, likesCount: n.likesCount });
      toast.error("Couldn't update like");
    } finally {
      setLikeBusy(false);
    }
  }

  async function sendReply() {
    const text = reply.trim();
    if (!text || replyBusy || n.isOwn) return;
    setReplyBusy(true);
    try {
      const res = await api.replyToNote(n.id, text);
      setReply("");
      onPatch(n.id, { repliesCount: n.repliesCount + 1 });
      haptics.success();
      toast.success("Reply sent");
      if (res.conversationId) {
        onClose();
        router.push(`/messages/${res.conversationId}`);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't send reply");
    } finally {
      setReplyBusy(false);
    }
  }

  function loadReplies() {
    if (replies) {
      setReplies(null);
      return;
    }
    void api
      .noteReplies(n.id)
      .then((r) => setReplies(r.items))
      .catch(() => setReplies([]));
  }

  function remove() {
    void api
      .deleteNote(n.id)
      .then(() => {
        toast.info("Note removed");
        onDeleted();
      })
      .catch(() => toast.error("Couldn't delete note"));
  }

  return (
    <BottomSheet visible={Boolean(note)} onClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          style={{ maxHeight: 520 }}
          contentContainerStyle={styles.sheetBody}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            style={styles.sheetHead}
            onPress={() => {
              onClose();
              router.push(`/user/${n.user.username}`);
            }}
          >
            <View style={styles.sheetAvatarRing}>
              <Avatar uri={n.user.avatarUrl} name={n.user.username} size={44} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.sheetUser} numberOfLines={1}>
                {n.isOwn ? "Your note" : `@${n.user.username}`}
              </Text>
              <Text style={styles.sheetKicker}>Note · {hoursLeft(n.expiresAt)}</Text>
            </View>
          </Pressable>

          <Text style={styles.sheetText}>{n.text}</Text>

          {n.audioUrl ? (
            <Pressable
              onPress={music.toggleSound}
              style={({ pressed }) => [styles.player, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={
                music.soundOn && music.playing ? "Mute note music" : "Play note music"
              }
            >
              <View
                style={[
                  styles.playerIcon,
                  { backgroundColor: music.playing ? colors.accent : colors.secondary },
                ]}
              >
                <Ionicons
                  name={music.playing && music.soundOn ? "musical-notes" : "volume-mute"}
                  size={16}
                  color={music.playing ? colors.accentInk : colors.bg}
                />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.playerTitle} numberOfLines={1}>
                  {n.audioTitle || "Music"}
                </Text>
                <Text style={styles.playerSub}>
                  {music.playing && music.soundOn
                    ? "Playing · tap to mute"
                    : music.playing
                      ? "Muted · tap for sound"
                      : "Loading…"}
                </Text>
              </View>
              <View
                style={[
                  styles.playerDot,
                  {
                    backgroundColor:
                      music.playing && music.soundOn ? colors.success : colors.muted,
                  },
                ]}
              />
            </Pressable>
          ) : n.audioTitle ? (
            <View style={styles.musicLine}>
              <Ionicons name="musical-notes" size={14} color={colors.muted} />
              <Text style={styles.musicLineText} numberOfLines={1}>
                {n.audioTitle}
              </Text>
            </View>
          ) : null}

          <View style={styles.stats}>
            <View style={styles.stat}>
              <Ionicons
                name={n.likedByViewer || (n.isOwn && n.likesCount > 0) ? "heart" : "heart-outline"}
                size={16}
                color={n.likedByViewer ? colors.like : colors.muted}
              />
              <Text style={styles.statText}>
                {n.likesCount} {n.likesCount === 1 ? "like" : "likes"}
              </Text>
            </View>
            {n.isOwn && n.repliesCount > 0 ? (
              <Pressable onPress={loadReplies} hitSlop={8}>
                <Text style={[styles.statText, styles.statLink]}>
                  {replies ? "Hide replies" : `${n.repliesCount} ${n.repliesCount === 1 ? "reply" : "replies"}`}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {n.isOwn && replies ? (
            <View style={styles.replies}>
              {replies.length === 0 ? (
                <Text style={styles.statText}>No replies yet</Text>
              ) : (
                replies.map((r) => (
                  <View key={r.id} style={styles.replyRow}>
                    <Avatar uri={r.user.avatarUrl} name={r.user.username} size={30} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.replyUser}>@{r.user.username}</Text>
                      <Text style={styles.replyText}>{r.text}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.sheetFoot}>
          {n.isOwn ? (
            <View style={styles.ownActions}>
              <View style={{ flex: 1 }}>
                <Button label="New note" variant="secondary" onPress={onNewNote} />
              </View>
              <Pressable
                onPress={remove}
                style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.replyBar}>
              <TextInput
                value={reply}
                onChangeText={setReply}
                maxLength={500}
                placeholder={`Reply to @${n.user.username}…`}
                placeholderTextColor={colors.muted}
                style={styles.replyInput}
                returnKeyType="send"
                onSubmitEditing={() => void sendReply()}
              />
              <Pressable
                onPress={() => void toggleLike()}
                disabled={likeBusy}
                hitSlop={6}
                style={styles.likeBtn}
                accessibilityLabel={n.likedByViewer ? "Unlike" : "Like"}
              >
                <Ionicons
                  name={n.likedByViewer ? "heart" : "heart-outline"}
                  size={24}
                  color={n.likedByViewer ? colors.like : colors.text}
                />
              </Pressable>
              {reply.trim() ? (
                <Pressable
                  onPress={() => void sendReply()}
                  disabled={replyBusy}
                  style={[styles.sendBtn, replyBusy && { opacity: 0.5 }]}
                >
                  <Text style={styles.sendText}>{replyBusy ? "…" : "Send"}</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    wrap: {},
    row: {
      gap: 12,
      paddingHorizontal: space.md,
      paddingTop: 4,
      paddingBottom: 12,
    },
    item: { width: 78, alignItems: "center" },
    bubbleSlot: {
      height: 52,
      width: "100%",
      alignItems: "center",
      justifyContent: "flex-end",
      marginBottom: -6,
      zIndex: 2,
    },
    bubble: {
      maxWidth: 88,
      minWidth: 52,
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 14,
      backgroundColor: colors.soft,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bubbleTail: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginTop: 2,
      marginLeft: -18,
      backgroundColor: colors.soft,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bubbleText: {
      fontFamily: fonts.bodyMedium,
      fontSize: 11,
      lineHeight: 14,
      color: colors.text,
      textAlign: "center",
    },
    bubblePlaceholder: { color: colors.muted },
    bubbleMusic: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 3,
      marginBottom: 2,
    },
    bubbleMusicText: {
      flexShrink: 1,
      fontFamily: fonts.bodySemi,
      fontSize: 9,
      color: colors.muted,
    },
    plus: {
      position: "absolute",
      right: -1,
      bottom: -1,
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.accent,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    label: {
      marginTop: 6,
      maxWidth: 76,
      fontFamily: fonts.bodyMedium,
      fontSize: 11,
      color: colors.muted,
      textAlign: "center",
    },
    pressed: { opacity: 0.85 },

    composer: { paddingHorizontal: space.xl, paddingBottom: space.md, gap: 14 },
    hint: {
      textAlign: "center",
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.muted,
    },
    composeBubble: {
      alignSelf: "center",
      width: "86%",
      minHeight: 96,
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 22,
      borderRadius: 22,
      backgroundColor: colors.soft,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: "center",
    },
    composeMusicText: {
      flexShrink: 1,
      fontFamily: fonts.bodySemi,
      fontSize: 11,
      color: colors.muted,
    },
    composeInput: {
      fontFamily: fonts.bodyMedium,
      fontSize: 17,
      lineHeight: 22,
      color: colors.text,
      textAlign: "center",
      paddingVertical: 0,
    },
    counter: {
      position: "absolute",
      right: 14,
      bottom: 6,
      fontFamily: fonts.mono,
      fontSize: 10,
      color: colors.muted,
    },
    addMusic: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.bg,
    },
    addMusicIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.accentSoft,
    },
    addMusicText: {
      flex: 1,
      fontFamily: fonts.bodySemi,
      fontSize: 14,
      color: colors.text,
    },
    trackRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 10,
      borderRadius: radius.md,
      backgroundColor: colors.accentTint,
      borderWidth: 1,
      borderColor: colors.accentSoft,
    },
    trackArt: {
      width: 40,
      height: 40,
      borderRadius: 10,
      overflow: "hidden",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.soft,
    },
    trackTitle: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.text },
    trackArtist: {
      marginTop: 2,
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.muted,
    },

    sheetBody: { paddingHorizontal: space.xl, paddingTop: 4, paddingBottom: space.md },
    sheetHead: { flexDirection: "row", alignItems: "center", gap: 12 },
    sheetAvatarRing: {
      padding: 2,
      borderRadius: 999,
      borderWidth: 2,
      borderColor: colors.accentSoft,
    },
    sheetUser: {
      fontFamily: fonts.bodyBold,
      fontSize: 15,
      color: colors.text,
      letterSpacing: -0.2,
    },
    sheetKicker: {
      marginTop: 2,
      fontFamily: fonts.monoBold,
      fontSize: 10,
      letterSpacing: 1.2,
      textTransform: "uppercase",
      color: colors.accent,
    },
    sheetText: {
      marginTop: 16,
      fontFamily: fonts.bodyMedium,
      fontSize: 20,
      lineHeight: 26,
      letterSpacing: -0.3,
      color: colors.text,
    },
    player: {
      marginTop: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.accentTint,
    },
    playerIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    playerTitle: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.text },
    playerSub: {
      marginTop: 2,
      fontFamily: fonts.body,
      fontSize: 11,
      color: colors.muted,
    },
    playerDot: { width: 8, height: 8, borderRadius: 4 },
    musicLine: {
      marginTop: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    musicLineText: {
      flexShrink: 1,
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.muted,
    },
    stats: {
      marginTop: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
    },
    stat: { flexDirection: "row", alignItems: "center", gap: 6 },
    statText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.muted },
    statLink: { color: colors.text },
    replies: {
      marginTop: 14,
      paddingTop: 14,
      gap: 12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    replyRow: { flexDirection: "row", gap: 10 },
    replyUser: { fontFamily: fonts.bodySemi, fontSize: 12, color: colors.text },
    replyText: {
      marginTop: 1,
      fontFamily: fonts.body,
      fontSize: 13,
      lineHeight: 18,
      color: colors.text,
    },
    sheetFoot: {
      paddingHorizontal: space.lg,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    ownActions: { flexDirection: "row", gap: 10 },
    deleteBtn: {
      flex: 1,
      minHeight: 40,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.dangerSoft,
    },
    deleteText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.danger },
    replyBar: { flexDirection: "row", alignItems: "center", gap: 8 },
    replyInput: {
      flex: 1,
      height: 44,
      paddingHorizontal: 16,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.soft,
      fontFamily: fonts.body,
      fontSize: 14,
      color: colors.text,
    },
    likeBtn: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
    sendBtn: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.accent,
    },
    sendText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accentInk },
  }),
);
