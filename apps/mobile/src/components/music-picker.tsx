import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { api, ApiError } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import { MUSIC_CATALOG, type MusicTrack } from "@/lib/music-catalog";
import { getExpoAv } from "@/lib/safe-native";
import { toast } from "@/lib/toast";
import { fonts, radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";

type PreviewSound = { unloadAsync: () => Promise<unknown> };

const SUGGESTED = MUSIC_CATALOG.filter((t) => t.id !== "original");

/**
 * Inline song search (Deezer / iTunes via backend) with 30s previews.
 * Picking a searched track imports it so the returned `audioUrl` is durable.
 */
export function MusicPicker({
  value,
  onPick,
  onBack,
}: {
  value: MusicTrack | null;
  onPick: (track: MusicTrack) => void;
  onBack: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MusicTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const preview = useRef<PreviewSound | null>(null);
  const gen = useRef(0);

  const q = query.trim();
  const searchMode = q.length >= 2;

  useEffect(() => {
    const token = ++gen.current;
    if (!searchMode) return;
    const t = setTimeout(() => {
      api
        .searchMusic(q)
        .then((rows) => {
          if (token !== gen.current) return;
          setError(null);
          setResults(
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
          if (token !== gen.current) return;
          setResults([]);
          setError(err instanceof ApiError ? err.message : "Music search unavailable");
        })
        .finally(() => {
          if (token === gen.current) setSearching(false);
        });
    }, 350);
    return () => clearTimeout(t);
  }, [q, searchMode]);

  useEffect(() => () => void stopPreview(), []);

  async function stopPreview() {
    const s = preview.current;
    preview.current = null;
    setPreviewingId(null);
    if (s) await s.unloadAsync().catch(() => undefined);
  }

  async function togglePreview(item: MusicTrack) {
    if (!item.previewUrl) return;
    const wasPlaying = previewingId === item.id;
    await stopPreview();
    if (wasPlaying) return;
    const av = await getExpoAv();
    if (!av) {
      toast.error("Audio playback needs a development build (not Expo Go).");
      return;
    }
    try {
      await av.Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
      });
      const { sound } = await av.Audio.Sound.createAsync(
        { uri: mediaUrl(item.previewUrl) },
        { shouldPlay: true },
      );
      preview.current = sound;
      setPreviewingId(item.id);
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) void stopPreview();
      });
    } catch {
      toast.error("Could not play this track.");
    }
  }

  async function pick(item: MusicTrack) {
    if (importingId) return;
    await stopPreview();
    if (!item.source) {
      onPick(item);
      return;
    }
    setImportingId(item.id);
    try {
      const res = await api.importMusic(item.source, item.id);
      onPick({ ...item, previewUrl: res.audioUrl, audioUrl: res.audioUrl });
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Couldn't add song. Try another track.",
      );
    } finally {
      setImportingId(null);
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            void stopPreview();
            onBack();
          }}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={(v) => {
              setQuery(v);
              setSearching(v.trim().length >= 2);
            }}
            placeholder="Search songs or artists"
            placeholderTextColor={colors.muted}
            autoCorrect={false}
            autoFocus
            returnKeyType="search"
            style={styles.searchInput}
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <Text style={styles.section}>{searchMode ? "Results" : "Suggested"}</Text>
      {searchMode && searching ? (
        <ActivityIndicator color={colors.accent} style={{ marginVertical: 16 }} />
      ) : searchMode && error ? (
        <Text style={styles.hint}>{error}</Text>
      ) : searchMode && results.length === 0 ? (
        <Text style={styles.hint}>No songs found.</Text>
      ) : null}

      <FlatList
        data={searchMode ? (searching ? [] : results) : SUGGESTED}
        keyExtractor={(item) => `${item.source ?? "zynon"}:${item.id}`}
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const selected = value?.id === item.id;
          const playing = previewingId === item.id;
          return (
            <Pressable
              onPress={() => void pick(item)}
              disabled={Boolean(importingId)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <Pressable
                onPress={() => void togglePreview(item)}
                disabled={!item.previewUrl}
                style={styles.art}
                accessibilityLabel={playing ? "Stop preview" : "Play preview"}
              >
                {item.artworkUrl ? (
                  <Image
                    source={{ uri: item.artworkUrl }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                ) : null}
                <View style={[styles.artOverlay, !item.artworkUrl && styles.artPlain]}>
                  <Ionicons
                    name={playing ? "pause" : item.previewUrl ? "play" : "musical-note"}
                    size={16}
                    color={item.artworkUrl ? "#fff" : colors.accent}
                  />
                </View>
              </Pressable>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.artist} numberOfLines={1}>
                  {item.artist}
                </Text>
              </View>
              {importingId === item.id ? (
                <ActivityIndicator color={colors.accent} />
              ) : selected ? (
                <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
              ) : (
                <Ionicons name="add-circle-outline" size={22} color={colors.muted} />
              )}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    wrap: { paddingHorizontal: space.lg, paddingBottom: space.sm },
    header: { flexDirection: "row", alignItems: "center", gap: 10 },
    search: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      height: 40,
      paddingHorizontal: 12,
      borderRadius: radius.pill,
      backgroundColor: colors.soft,
      borderWidth: 1,
      borderColor: colors.border,
    },
    searchInput: {
      flex: 1,
      color: colors.text,
      fontFamily: fonts.body,
      fontSize: 14,
      paddingVertical: 0,
    },
    section: {
      marginTop: space.lg,
      marginBottom: 6,
      fontFamily: fonts.monoBold,
      fontSize: 10,
      letterSpacing: 1.4,
      textTransform: "uppercase",
      color: colors.muted,
    },
    hint: {
      fontFamily: fonts.body,
      fontSize: 13,
      color: colors.muted,
      marginVertical: 12,
    },
    list: { maxHeight: 380 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 8,
      borderRadius: radius.sm,
    },
    rowPressed: { backgroundColor: colors.hover },
    art: {
      width: 44,
      height: 44,
      borderRadius: 10,
      overflow: "hidden",
      backgroundColor: colors.soft,
    },
    artOverlay: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.28)",
    },
    artPlain: { backgroundColor: colors.accentTint },
    title: {
      fontFamily: fonts.bodySemi,
      fontSize: 14,
      color: colors.text,
    },
    artist: {
      marginTop: 2,
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.muted,
    },
  }),
);
