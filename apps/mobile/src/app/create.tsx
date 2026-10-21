import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as VideoThumbnails from "expo-video-thumbnails";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api, ApiError } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import { ASPECTS, cropImageToAspect, type AspectId } from "@/lib/media-edit";
import { assetRatio } from "@/lib/media-aspect";
import {
  MEDIA_FILTERS,
  type FilterId,
} from "@/lib/media-filters";
import {
  MUSIC_CATALOG,
  trackLabel,
  type MusicTrack,
} from "@/lib/music-catalog";
import { AR_EFFECTS, type EffectId } from "@/lib/ar-effects";
import { getExpoAv } from "@/lib/safe-native";
import type { StorySticker } from "@/lib/types";
import { radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Button, Field } from "@/components/ui";
import { MentionField } from "@/components/mention-field";
import { haptics } from "@/lib/haptics";
import { toast } from "@/lib/toast";

type SoundHandle = {
  unloadAsync: () => Promise<unknown>;
  setOnPlaybackStatusUpdate: (
    cb: (status: { isLoaded: boolean; didJustFinish?: boolean }) => void,
  ) => void;
};

type Mode = "post" | "story" | "reel";

type Asset = {
  uri: string;
  mime: string;
  name: string;
  /** width / height reported by the picker (or the crop target). */
  ratio?: number;
};

const TTL_OPTIONS = [
  { hours: 12, label: "12h" },
  { hours: 24, label: "24h" },
  { hours: 48, label: "48h" },
  { hours: 168, label: "7d" },
];

export default function CreatePostScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    remixOf?: string;
    audioTitle?: string;
    audioUrl?: string;
    mode?: string;
  }>();
  const remixOfId = typeof params.remixOf === "string" ? params.remixOf : undefined;

  const [assets, setAssets] = useState<Asset[]>([]);
  const [coverStill, setCoverStill] = useState<Asset | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>(
    remixOfId || params.mode === "reel"
      ? "reel"
      : params.mode === "story"
        ? "story"
        : "post",
  );
  const [alsoOnFeed, setAlsoOnFeed] = useState(false);
  const [active, setActive] = useState(0);
  const [aspect, setAspect] = useState<AspectId>("1:1");
  const [filter, setFilter] = useState<FilterId>("none");
  const [effect, setEffect] = useState<EffectId>("none");
  const [location, setLocation] = useState("");
  const [peopleTags, setPeopleTags] = useState("");
  const [collabTags, setCollabTags] = useState("");
  const [altText, setAltText] = useState("");
  const [scheduleHours, setScheduleHours] = useState(0);
  const [isTrialReel, setIsTrialReel] = useState(false);
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [templates, setTemplates] = useState<
    Array<{ id: string; title: string }>
  >([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(30);
  const [draftHint, setDraftHint] = useState<string | null>(null);
  const [musicOpen, setMusicOpen] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const previewSound = useRef<SoundHandle | null>(null);
  const [musicQuery, setMusicQuery] = useState("");
  const [musicResults, setMusicResults] = useState<MusicTrack[]>([]);
  const [musicSearching, setMusicSearching] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const musicGen = useRef(0);
  const [track, setTrack] = useState<MusicTrack | null>(() => {
    if (params.audioTitle) {
      return {
        id: "remix-audio",
        title: String(params.audioTitle),
        artist: "From remix",
        previewUrl: params.audioUrl ? String(params.audioUrl) : undefined,
      };
    }
    return null;
  });

  // Story extras
  const [closeFriendsOnly, setCloseFriendsOnly] = useState(false);
  const [ttlHours, setTtlHours] = useState(24);
  const [stickerText, setStickerText] = useState("");
  const [mention, setMention] = useState("");
  const [pollQ, setPollQ] = useState("");
  const [pollA, setPollA] = useState("");
  const [pollB, setPollB] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [countdownTitle, setCountdownTitle] = useState("");
  const [addYours, setAddYours] = useState("");

  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const preview = assets[active] ?? assets[0] ?? null;
  const isVideo = Boolean(preview?.mime.startsWith("video/"));
  const filterMeta = MEDIA_FILTERS.find((f) => f.id === filter);
  const effectMeta = AR_EFFECTS.find((e) => e.id === effect);
  const aspectRatio =
    ASPECTS.find((a) => a.id === aspect)?.ratio ?? (isVideo ? 9 / 16 : 1);

  const player = useVideoPlayer(isVideo && preview ? preview.uri : null, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  useEffect(() => {
    if (remixOfId) setMode("reel");
  }, [remixOfId]);

  useEffect(() => {
    void api
      .reelTemplates()
      .then((r) => setTemplates(r.templates))
      .catch(() => setTemplates([]));
  }, []);

  useEffect(() => {
    return () => {
      void previewSound.current?.unloadAsync();
    };
  }, []);

  useEffect(() => {
    if (remixOfId) return;
    void api
      .getDraft()
      .then((d) => {
        if (!d) return;
        if (d.caption) setCaption(d.caption);
        if (d.altText) setAltText(d.altText);
        setDraftHint(
          d.updatedAt
            ? `Draft restored · ${new Date(d.updatedAt).toLocaleString()}`
            : "Draft restored",
        );
      })
      .catch(() => undefined);
  }, [remixOfId]);

  useEffect(() => {
    if (mode !== "post") return;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      void api
        .upsertDraft({
          caption: caption.trim() || null,
          mediaUrls: [],
        })
        .then(() => setDraftHint("Draft saved"))
        .catch(() => undefined);
    }, 800);
    return () => {
      if (draftTimer.current) clearTimeout(draftTimer.current);
    };
  }, [caption, mode]);

  async function pick() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast.error("Allow photo library access to continue.");
      return;
    }
    const allowsMultiple = mode === "post";
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: mode === "reel" ? ["videos"] : ["images", "videos"],
      quality: 0.9,
      videoMaxDuration: 90,
      allowsMultipleSelection: allowsMultiple,
      selectionLimit: allowsMultiple ? 10 : 1,
    });
    if (result.canceled || !result.assets.length) return;
    const next = result.assets.slice(0, 10).map((asset, i) => {
      const type =
        asset.mimeType ??
        (asset.type === "video" ? "video/mp4" : "image/jpeg");
      return {
        uri: asset.uri,
        mime: type,
        ratio: assetRatio(asset),
        name:
          asset.fileName ??
          (type.startsWith("video/") ? `video-${i}.mp4` : `photo-${i}.jpg`),
      };
    });
    setAssets(next);
    setActive(0);
    setTrimStart(0);
    setTrimEnd(30);
  }

  async function applyCropToCover() {
    if (!preview || preview.mime.startsWith("video/")) return;
    setBusy(true);
    try {
      const uri = await cropImageToAspect(preview.uri, aspect);
      setAssets((prev) =>
        prev.map((a, i) =>
          i === active
            ? {
                ...a,
                uri,
                name: a.name.replace(/\.\w+$/, ".jpg"),
                mime: "image/jpeg",
                ratio: ASPECTS.find((x) => x.id === aspect)?.ratio ?? a.ratio,
              }
            : a,
        ),
      );
    } catch {
      toast.error("Could not crop this image.");
    } finally {
      setBusy(false);
    }
  }

  function setAsCover(index: number) {
    if (index <= 0) return;
    setAssets((prev) => {
      if (index >= prev.length) return prev;
      const next = [...prev];
      const [picked] = next.splice(index, 1);
      if (!picked) return prev;
      return [picked, ...next];
    });
    setActive(0);
  }

  async function pickCoverStill() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast.error("Allow photo library access to continue.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.9,
      allowsMultipleSelection: false,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setCoverStill({
      uri: asset.uri,
      mime: asset.mimeType ?? "image/jpeg",
      name: asset.fileName ?? "cover.jpg",
    });
  }

  async function grabCoverFromFrame() {
    if (!preview?.mime.startsWith("video/")) return;
    setBusy(true);
    try {
      const { uri } = await VideoThumbnails.getThumbnailAsync(preview.uri, {
        time: Math.max(0, Math.floor(trimStart * 1000)),
        quality: 0.85,
      });
      setCoverStill({
        uri,
        mime: "image/jpeg",
        name: "cover-frame.jpg",
      });
    } catch {
      toast.error("Could not grab a cover from this video.");
    } finally {
      setBusy(false);
    }
  }

  // Debounced Deezer / iTunes search while the music sheet is open.
  useEffect(() => {
    const q = musicQuery.trim();
    const gen = ++musicGen.current;
    if (!musicOpen || q.length < 2) return;
    const t = setTimeout(() => {
      api
        .searchMusic(q)
        .then((rows) => {
          if (gen !== musicGen.current) return;
          setMusicError(null);
          setMusicResults(
            rows.map((r) => ({
              id: r.id,
              title: r.title,
              artist: r.artist,
              previewUrl: r.previewUrl ?? undefined,
              source: r.source,
              artworkUrl: r.artworkUrl,
            })),
          );
        })
        .catch((err) => {
          if (gen !== musicGen.current) return;
          setMusicResults([]);
          setMusicError(
            err instanceof ApiError ? err.message : "Music search unavailable",
          );
        })
        .finally(() => {
          if (gen === musicGen.current) setMusicSearching(false);
        });
    }, 350);
    return () => clearTimeout(t);
  }, [musicQuery, musicOpen]);

  async function stopPreviewSound() {
    const s = previewSound.current;
    previewSound.current = null;
    setPreviewingId(null);
    if (s) await s.unloadAsync().catch(() => undefined);
  }

  async function pickTrack(item: MusicTrack) {
    if (importingId) return;
    await stopPreviewSound();
    if (!item.source) {
      setTrack(item);
      setMusicOpen(false);
      return;
    }
    setImportingId(item.id);
    try {
      const res = await api.importMusic(item.source, item.id);
      setTrack({ ...item, previewUrl: res.audioUrl, audioUrl: res.audioUrl });
      setMusicOpen(false);
      setMusicQuery("");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't add song. Try another track.");
    } finally {
      setImportingId(null);
    }
  }

  async function togglePreview(item: MusicTrack) {
    if (!item.previewUrl) return;
    const av = await getExpoAv();
    if (!av) {
      toast.error("Audio playback needs a development build (not Expo Go).");
      return;
    }
    try {
      if (previewSound.current) {
        await previewSound.current.unloadAsync();
        previewSound.current = null;
      }
      if (previewingId === item.id) {
        setPreviewingId(null);
        return;
      }
      await av.Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
      });
      const { sound } = await av.Audio.Sound.createAsync(
        { uri: mediaUrl(item.previewUrl) },
        { shouldPlay: true },
      );
      previewSound.current = sound;
      setPreviewingId(item.id);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded) return;
        if (status.didJustFinish) {
          setPreviewingId(null);
          void sound.unloadAsync();
          if (previewSound.current === sound) previewSound.current = null;
        }
      });
    } catch {
      toast.error("Could not play this track.");
      setPreviewingId(null);
    }
  }

  function buildStickers(): StorySticker[] {
    const stickers: StorySticker[] = [];
    if (stickerText.trim()) {
      stickers.push({ type: "text", text: stickerText.trim() });
    }
    if (mention.trim()) {
      stickers.push({
        type: "mention",
        username: mention.replace(/^@/, "").trim().toLowerCase(),
      });
    }
    if (pollQ.trim() && pollA.trim() && pollB.trim()) {
      stickers.push({
        type: "poll",
        question: pollQ.trim(),
        options: [pollA.trim(), pollB.trim()],
      });
    }
    if (linkUrl.trim()) {
      stickers.push({ type: "link", url: linkUrl.trim() });
    }
    if (countdownTitle.trim()) {
      stickers.push({
        type: "countdown",
        title: countdownTitle.trim(),
        endsAt: new Date(Date.now() + 7 * 24 * 3600_000).toISOString(),
      });
    }
    if (addYours.trim()) {
      stickers.push({ type: "add_yours", prompt: addYours.trim() });
    }
    return stickers;
  }

  async function submit() {
    if (!assets.length || busy) return;
    const first = assets[0]!;
    if (mode === "reel" && !first.mime.startsWith("video/")) {
      toast.error("Pick a video clip for Reels.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "story") {
        await api.createStory({
          uri: first.uri,
          name: first.name,
          type: first.mime,
          caption: caption.trim() || undefined,
          closeFriendsOnly,
          ttlHours,
          stickers: buildStickers(),
        });
        haptics.success();
        toast.success(closeFriendsOnly ? "Shared to Close Friends" : "Story shared");
        router.back();
        return;
      }
      const trim =
        first.mime.startsWith("video/") && trimEnd > trimStart
          ? { start: trimStart, end: trimEnd }
          : undefined;
      const audioTitle =
        track && track.id !== "original"
          ? trackLabel(track)
          : track?.id === "original"
            ? "Original audio"
            : undefined;
      const { enqueueMobilePost } = await import("@/lib/upload-queue");
      enqueueMobilePost({
        uri: first.uri,
        name: first.name,
        type: first.mime,
        aspectRatio: first.ratio,
        extras: assets.slice(1).map((a) => ({
          uri: a.uri,
          name: a.name,
          type: a.mime,
        })),
        coverUri: coverStill
          ? {
              uri: coverStill.uri,
              name: coverStill.name,
              type: coverStill.mime,
            }
          : undefined,
        caption: caption.trim() || undefined,
        isReel: mode === "reel",
        alsoOnFeed: mode === "reel" ? alsoOnFeed : true,
        audioTitle,
        audioUrl: track?.audioUrl ?? track?.previewUrl,
        remixOfId,
        location: location.trim() || undefined,
        taggedUsernames: peopleTags
          .split(/[\s,]+/)
          .map((u) => u.replace(/^@/, "").trim())
          .filter(Boolean),
        collabUsernames: collabTags
          .split(/[\s,]+/)
          .map((u) => u.replace(/^@/, "").trim())
          .filter(Boolean),
        altText: altText.trim() || undefined,
        scheduledAt:
          scheduleHours > 0
            ? new Date(Date.now() + scheduleHours * 3600_000).toISOString()
            : undefined,
        isTrialReel: mode === "reel" ? isTrialReel : undefined,
        templateId: mode === "reel" ? templateId ?? undefined : undefined,
        filter: !first.mime.startsWith("video/") ? filter : undefined,
        trim,
      });
      void api.clearDraft().catch(() => undefined);
      haptics.tap();
      toast.info(mode === "reel" ? "Uploading your reel…" : "Uploading your post…");
      router.back();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't share. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const title =
    remixOfId
      ? "Remix Reel"
      : mode === "story"
        ? "New story"
        : mode === "reel"
          ? "New Reel"
          : "New post";

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title }} />
      <View style={styles.tabs}>
        {(
          [
            ["post", "Post"],
            ["reel", "Reel"],
            ["story", "Story"],
          ] as const
        ).map(([id, label]) => (
          <Button
            key={id}
            label={label}
            size="sm"
            variant={mode === id ? "primary" : "secondary"}
            onPress={() => {
              if (remixOfId && id !== "reel") return;
              setMode(id);
              if (id !== "post" && assets.length > 1) {
                setAssets((prev) => prev.slice(0, 1));
                setActive(0);
              }
            }}
          />
        ))}
      </View>

      {remixOfId ? (
        <View style={styles.remixBanner}>
          <Ionicons name="git-branch-outline" size={16} color={colors.accent} />
          <Text style={styles.remixText}>
            Remix · audio credit carried from original
            {track ? ` · ${track.title}` : ""}
          </Text>
        </View>
      ) : null}

      {draftHint && mode === "post" ? (
        <Text style={styles.draftHint}>{draftHint}</Text>
      ) : null}

      {preview ? (
        <View style={[styles.previewFrame, { aspectRatio }]}>
          {isVideo ? (
            <VideoView
              player={player}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              nativeControls
            />
          ) : (
            <>
              <Image
                source={{ uri: preview.uri }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
              {filterMeta?.tint ? (
                <View
                  pointerEvents="none"
                  style={[StyleSheet.absoluteFill, { backgroundColor: filterMeta.tint }]}
                />
              ) : null}
            </>
          )}
          {effectMeta?.overlay ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: effectMeta.overlay,
                  // vignette: darker edges via border simulation
                  ...(effect === "vignette"
                    ? {
                        borderWidth: 28,
                        borderColor: "rgba(0,0,0,0.55)",
                        backgroundColor: "transparent",
                      }
                    : null),
                },
              ]}
            />
          ) : null}
          {effectMeta?.glow ? (
            <View
              pointerEvents="none"
              style={[
                styles.effectGlow,
                { backgroundColor: effectMeta.glow },
              ]}
            />
          ) : null}
        </View>
      ) : (
        <View style={[styles.placeholder, { aspectRatio: aspectRatio || 1 }]}>
          <Text style={styles.placeholderText}>
            {mode === "reel"
              ? "Choose a video for your Reel"
              : mode === "post"
                ? "Choose up to 10 photos or videos"
                : "Choose a photo or video"}
          </Text>
          <Button label="Pick from library" onPress={() => void pick()} />
        </View>
      )}

      {assets.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbs}
        >
          {assets.map((a, i) => (
            <Pressable
              key={`${a.uri}-${i}`}
              onPress={() => setActive(i)}
              onLongPress={() => setAsCover(i)}
              style={[styles.thumbWrap, i === active && styles.thumbActive]}
            >
              <Image
                source={{ uri: a.uri }}
                style={styles.thumb}
                contentFit="cover"
              />
              {i === 0 ? (
                <View style={styles.coverBadge}>
                  <Text style={styles.coverBadgeText}>Cover</Text>
                </View>
              ) : null}
              <Pressable
                style={styles.thumbRemove}
                hitSlop={8}
                onPress={() => {
                  setAssets((prev) => prev.filter((_, j) => j !== i));
                  setActive((cur) =>
                    Math.max(0, cur === i ? 0 : cur > i ? cur - 1 : cur),
                  );
                }}
              >
                <Ionicons name="close-circle" size={18} color="#fff" />
              </Pressable>
            </Pressable>
          ))}
          {assets.length < 10 ? (
            <Pressable style={styles.addThumb} onPress={() => void pick()}>
              <Ionicons name="add" size={22} color={colors.muted} />
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}

      {assets.length > 1 ? (
        <Text style={styles.hint}>Long-press a slide to set it as cover.</Text>
      ) : null}

      {preview && !isVideo ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Filter</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {MEDIA_FILTERS.map((f) => (
              <Pressable
                key={f.id}
                onPress={() => setFilter(f.id)}
                style={styles.filterChip}
              >
                <View
                  style={[
                    styles.filterSwatch,
                    { backgroundColor: f.swatch },
                    filter === f.id && styles.filterSwatchActive,
                  ]}
                />
                <Text
                  style={[
                    styles.chipText,
                    filter === f.id && styles.chipTextActive,
                  ]}
                >
                  {f.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={styles.sectionTitle}>Effects</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rowWrap}
          >
            {AR_EFFECTS.map((e) => (
              <Pressable
                key={e.id}
                onPress={() => setEffect(e.id)}
                style={[styles.chip, effect === e.id && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    effect === e.id && styles.chipTextActive,
                  ]}
                >
                  {e.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <Text style={styles.sectionTitle}>Aspect</Text>
          <View style={styles.rowWrap}>
            {ASPECTS.map((a) => (
              <Pressable
                key={a.id}
                onPress={() => setAspect(a.id)}
                style={[
                  styles.chip,
                  aspect === a.id && styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    aspect === a.id && styles.chipTextActive,
                  ]}
                >
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <Button
            label="Apply crop"
            variant="secondary"
            size="sm"
            onPress={() => void applyCropToCover()}
            disabled={busy || aspect === "original"}
          />
        </View>
      ) : null}

      {preview && isVideo && (mode === "post" || mode === "reel") ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Trim (seconds)</Text>
          <Text style={styles.hint}>
            Cloudinary clips use start→end. Local uploads keep the full file.
          </Text>
          <View style={styles.trimRow}>
            <Field
              value={String(trimStart)}
              onChangeText={(t) => setTrimStart(Math.max(0, Number(t) || 0))}
              keyboardType="number-pad"
              placeholder="Start"
              style={styles.trimField}
            />
            <Text style={styles.trimSep}>→</Text>
            <Field
              value={String(trimEnd)}
              onChangeText={(t) => setTrimEnd(Math.max(1, Number(t) || 1))}
              keyboardType="number-pad"
              placeholder="End"
              style={styles.trimField}
            />
          </View>
          <Text style={styles.sectionTitle}>Cover</Text>
          <Text style={styles.hint}>
            Optional still used as the grid thumbnail for this video.
          </Text>
          {coverStill ? (
            <View style={styles.coverStillRow}>
              <Image
                source={{ uri: coverStill.uri }}
                style={styles.coverStillThumb}
                contentFit="cover"
              />
              <Button
                label="Change"
                variant="secondary"
                size="sm"
                onPress={() => void pickCoverStill()}
              />
              <Button
                label="Remove"
                variant="ghost"
                size="sm"
                onPress={() => setCoverStill(null)}
              />
            </View>
          ) : (
            <View style={styles.coverStillRow}>
              <Button
                label="Use frame at trim start"
                variant="secondary"
                size="sm"
                onPress={() => void grabCoverFromFrame()}
                disabled={busy}
              />
              <Button
                label="Pick image"
                variant="ghost"
                size="sm"
                onPress={() => void pickCoverStill()}
              />
            </View>
          )}
        </View>
      ) : null}

      {preview && isVideo ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Effects</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rowWrap}
          >
            {AR_EFFECTS.map((e) => (
              <Pressable
                key={e.id}
                onPress={() => setEffect(e.id)}
                style={[styles.chip, effect === e.id && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    effect === e.id && styles.chipTextActive,
                  ]}
                >
                  {e.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {(mode === "reel" || mode === "post") && preview ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Music</Text>
          <Pressable
            style={styles.musicRow}
            onPress={() => setMusicOpen(true)}
          >
            <Ionicons name="musical-notes-outline" size={20} color={colors.text} />
            <Text style={styles.musicLabel} numberOfLines={1}>
              {track ? trackLabel(track) : "Add music"}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
          {track ? (
            <Button
              label="Clear music"
              variant="ghost"
              size="sm"
              onPress={() => setTrack(null)}
            />
          ) : null}
        </View>
      ) : null}

      {(mode === "post" || mode === "reel") && preview ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Location</Text>
          <Field
            value={location}
            onChangeText={setLocation}
            placeholder="Add a place"
            autoCapitalize="words"
          />
          <Text style={styles.sectionTitle}>Tag people</Text>
          <Field
            value={peopleTags}
            onChangeText={setPeopleTags}
            placeholder="Usernames, comma-separated"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={styles.sectionTitle}>Invite collabs</Text>
          <Field
            value={collabTags}
            onChangeText={setCollabTags}
            placeholder="Collaborator usernames"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={styles.sectionTitle}>Alt text</Text>
          <Field
            value={altText}
            onChangeText={setAltText}
            placeholder="Describe this media for accessibility"
            multiline
          />
          <Text style={styles.sectionTitle}>Schedule</Text>
          <View style={styles.rowWrap}>
            {[
              { h: 0, label: "Now" },
              { h: 1, label: "1h" },
              { h: 6, label: "6h" },
              { h: 24, label: "Tomorrow" },
            ].map((o) => (
              <Pressable
                key={o.h}
                onPress={() => setScheduleHours(o.h)}
                style={[
                  styles.chip,
                  scheduleHours === o.h && styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    scheduleHours === o.h && styles.chipTextActive,
                  ]}
                >
                  {o.label}
                </Text>
              </Pressable>
            ))}
          </View>
          {mode === "reel" ? (
            <>
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>Trial Reel</Text>
                <Switch
                  value={isTrialReel}
                  onValueChange={setIsTrialReel}
                  trackColor={{ false: colors.soft, true: colors.accent }}
                  thumbColor={colors.white}
                />
              </View>
              <Text style={styles.hint}>
                Hidden from existing followers — tests reach with new people.
              </Text>
              {templates.length > 0 ? (
                <>
                  <Text style={styles.sectionTitle}>Template</Text>
                  <View style={styles.rowWrap}>
                    {templates.map((t) => (
                      <Pressable
                        key={t.id}
                        onPress={() =>
                          setTemplateId((prev) =>
                            prev === t.id ? null : t.id,
                          )
                        }
                        style={[
                          styles.chip,
                          templateId === t.id && styles.chipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            templateId === t.id && styles.chipTextActive,
                          ]}
                        >
                          {t.title}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}

      <MentionField
        value={caption}
        onChangeText={setCaption}
        placeholder="Caption (optional) — @ to tag"
        style={{ marginTop: space.lg }}
        multiline
      />
      {(mode === "post" || mode === "reel") && preview ? (
        <Button
          label={aiBusy ? "Suggesting…" : "AI caption ideas"}
          variant="secondary"
          size="sm"
          disabled={aiBusy}
          onPress={() => {
            setAiBusy(true);
            void api
              .suggestCaption({
                location: location.trim() || undefined,
                mood: caption.trim().slice(0, 80) || undefined,
              })
              .then((r) => {
                const pick = r.suggestions[0];
                if (pick) setCaption(pick);
              })
              .catch(() =>
                toast.error("Could not suggest a caption."),
              )
              .finally(() => setAiBusy(false));
          }}
        />
      ) : null}

      {mode === "story" ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Story options</Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Close friends only</Text>
            <Switch
              value={closeFriendsOnly}
              onValueChange={setCloseFriendsOnly}
              trackColor={{ false: colors.soft, true: colors.accent }}
              thumbColor={colors.white}
            />
          </View>
          <Text style={styles.hint}>Duration</Text>
          <View style={styles.rowWrap}>
            {TTL_OPTIONS.map((o) => (
              <Pressable
                key={o.hours}
                onPress={() => setTtlHours(o.hours)}
                style={[
                  styles.chip,
                  ttlHours === o.hours && styles.chipActive,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    ttlHours === o.hours && styles.chipTextActive,
                  ]}
                >
                  {o.label}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.sectionTitle}>Stickers</Text>
          <Field
            value={stickerText}
            onChangeText={setStickerText}
            placeholder="Text sticker"
          />
          <Field
            value={mention}
            onChangeText={setMention}
            placeholder="@username mention"
            autoCapitalize="none"
            style={{ marginTop: 8 }}
          />
          <Field
            value={pollQ}
            onChangeText={setPollQ}
            placeholder="Poll question"
            style={{ marginTop: 8 }}
          />
          <View style={styles.trimRow}>
            <Field
              value={pollA}
              onChangeText={setPollA}
              placeholder="Option A"
              style={styles.trimField}
            />
            <Field
              value={pollB}
              onChangeText={setPollB}
              placeholder="Option B"
              style={styles.trimField}
            />
          </View>
          <Field
            value={linkUrl}
            onChangeText={setLinkUrl}
            placeholder="Link sticker URL"
            autoCapitalize="none"
            style={{ marginTop: 8 }}
          />
          <Field
            value={countdownTitle}
            onChangeText={setCountdownTitle}
            placeholder="Countdown title"
            style={{ marginTop: 8 }}
          />
          <Field
            value={addYours}
            onChangeText={setAddYours}
            placeholder="Add Yours prompt"
            style={{ marginTop: 8 }}
          />
        </View>
      ) : null}

      {mode === "reel" ? (
        <View style={{ marginTop: space.md }}>
          <Button
            label={alsoOnFeed ? "Also on Feed ✓" : "Also post to Feed"}
            variant="secondary"
            onPress={() => setAlsoOnFeed((v) => !v)}
          />
        </View>
      ) : null}

      <View style={styles.actions}>
        {assets.length ? (
          <Button
            label="Change media"
            variant="secondary"
            onPress={() => void pick()}
          />
        ) : null}
        {mode === "post" && (caption.trim() || assets.length) ? (
          <Button
            label="Clear draft"
            variant="ghost"
            onPress={() => {
              void api.clearDraft().then(() => {
                setCaption("");
                setDraftHint(null);
              });
            }}
          />
        ) : null}
        <Button
          label={busy ? "Sharing…" : remixOfId ? "Share remix" : "Share"}
          onPress={() => void submit()}
          loading={busy}
          disabled={!assets.length}
        />
      </View>

      <Modal
        visible={musicOpen}
        animationType="slide"
        transparent
        onRequestClose={() => {
          void stopPreviewSound();
          setMusicOpen(false);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            void stopPreviewSound();
            setMusicOpen(false);
          }}
        >
          <Pressable
            style={styles.modalSheet}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.modalTitle}>Music</Text>
            <TextInput
              value={musicQuery}
              onChangeText={(v) => {
                setMusicQuery(v);
                setMusicSearching(v.trim().length >= 2);
              }}
              placeholder="Search songs or artists"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              returnKeyType="search"
              style={styles.musicSearch}
            />
            {musicQuery.trim().length < 2 ? null : musicSearching ? (
              <Text style={styles.musicHint}>Searching…</Text>
            ) : musicError ? (
              <Text style={styles.musicHint}>{musicError}</Text>
            ) : musicQuery.trim().length >= 2 && musicResults.length === 0 ? (
              <Text style={styles.musicHint}>No songs found.</Text>
            ) : null}
            <FlatList
              data={
                musicQuery.trim().length >= 2 ? musicResults : MUSIC_CATALOG
              }
              keyExtractor={(item) => item.id}
              style={{ maxHeight: 360 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <View style={styles.musicItem}>
                  {item.artworkUrl ? (
                    <Image
                      source={{ uri: item.artworkUrl }}
                      style={styles.musicArt}
                      contentFit="cover"
                    />
                  ) : null}
                  {item.previewUrl ? (
                    <Pressable
                      onPress={() => void togglePreview(item)}
                      hitSlop={8}
                      style={styles.previewBtn}
                    >
                      <Ionicons
                        name={
                          previewingId === item.id
                            ? "pause-circle"
                            : "play-circle-outline"
                        }
                        size={28}
                        color={colors.accent}
                      />
                    </Pressable>
                  ) : (
                    <View style={styles.previewBtn}>
                      <Ionicons
                        name="musical-note"
                        size={22}
                        color={colors.muted}
                      />
                    </View>
                  )}
                  <Pressable
                    style={{ flex: 1 }}
                    disabled={Boolean(importingId)}
                    onPress={() => void pickTrack(item)}
                  >
                    <Text style={styles.musicItemTitle} numberOfLines={1}>
                      {item.title}
                    </Text>
                    <Text style={styles.musicItemArtist} numberOfLines={1}>
                      {item.artist}
                    </Text>
                  </Pressable>
                  {importingId === item.id ? (
                    <ActivityIndicator color={colors.accent} />
                  ) : track?.id === item.id ? (
                    <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
                  ) : null}
                </View>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.xl, paddingBottom: 48 },
    tabs: {
      flexDirection: "row",
      gap: 8,
      marginBottom: space.md,
      flexWrap: "wrap",
    },
    draftHint: {
      fontSize: 12,
      color: colors.muted,
      marginBottom: space.sm,
      fontWeight: "500",
    },
    previewFrame: {
      width: "100%",
      borderRadius: 16,
      overflow: "hidden",
      backgroundColor: colors.black,
    },
    placeholder: {
      borderRadius: 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderStyle: "dashed",
      alignItems: "center",
      justifyContent: "center",
      gap: 12,
      backgroundColor: colors.surface,
      width: "100%",
    },
    placeholderText: {
      color: colors.muted,
      fontSize: 14,
      fontWeight: "500",
      textAlign: "center",
      paddingHorizontal: 24,
    },
    thumbs: { gap: 8, paddingVertical: 12 },
    thumbWrap: {
      width: 64,
      height: 64,
      borderRadius: radius.sm,
      overflow: "hidden",
      borderWidth: 2,
      borderColor: "transparent",
    },
    thumbActive: { borderColor: colors.accent },
    thumb: { width: "100%", height: "100%" },
    thumbRemove: { position: "absolute", top: 2, right: 2 },
    addThumb: {
      width: 64,
      height: 64,
      borderRadius: radius.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderStyle: "dashed",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
    },
    section: { marginTop: space.lg, gap: 8 },
    sectionTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.text,
      letterSpacing: 0.2,
    },
    hint: { fontSize: 12, color: colors.muted },
    rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.soft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    chipText: { fontSize: 13, fontWeight: "600", color: colors.muted },
    chipTextActive: { color: colors.accent },
    trimRow: { flexDirection: "row", gap: 8, alignItems: "center" },
    trimField: { flex: 1 },
    trimSep: { color: colors.muted, fontWeight: "700" },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    switchLabel: { fontSize: 15, color: colors.text, fontWeight: "500" },
    actions: { marginTop: space.lg, gap: 10 },
    remixBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.accentSoft,
      borderRadius: radius.md,
      padding: 12,
      marginBottom: space.md,
    },
    remixText: { flex: 1, fontSize: 13, color: colors.text, fontWeight: "500" },
    coverBadge: {
      position: "absolute",
      left: 4,
      bottom: 4,
      backgroundColor: "rgba(0,0,0,0.65)",
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    coverBadgeText: { color: "#fff", fontSize: 9, fontWeight: "700" },
    coverStillRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    coverStillThumb: {
      width: 56,
      height: 56,
      borderRadius: radius.sm,
    },
    musicRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    musicLabel: { flex: 1, fontSize: 15, color: colors.text, fontWeight: "500" },
    modalBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.4)",
      justifyContent: "flex-end",
    },
    modalSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      padding: space.lg,
      paddingBottom: space.xl,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.text,
      marginBottom: 12,
    },
    musicItem: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      gap: 10,
    },
    musicItemTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
    musicItemArtist: { fontSize: 12, color: colors.muted, marginTop: 2 },
    musicArt: { width: 40, height: 40, borderRadius: radius.sm },
    musicSearch: {
      height: 44,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.md,
      paddingHorizontal: 12,
      color: colors.text,
      backgroundColor: colors.bg,
      marginBottom: 8,
    },
    musicHint: { fontSize: 12, color: colors.muted, marginBottom: 6 },
    previewBtn: { width: 36, alignItems: "center" },
    filterRow: { gap: 12, paddingVertical: 4 },
    filterChip: { alignItems: "center", gap: 6, width: 64 },
    filterSwatch: {
      width: 52,
      height: 52,
      borderRadius: 26,
      borderWidth: 2,
      borderColor: "transparent",
    },
    filterSwatchActive: {
      borderColor: colors.accent,
    },
    effectGlow: {
      position: "absolute",
      width: "55%",
      height: "40%",
      top: "18%",
      alignSelf: "center",
      left: "22%",
      borderRadius: 999,
      opacity: 0.9,
    },
  }),
);
