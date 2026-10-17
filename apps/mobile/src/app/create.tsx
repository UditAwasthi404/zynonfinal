import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { router, Stack } from "expo-router";
import { api, ApiError } from "@/lib/api";
import { colors, space } from "@/lib/theme";
import { Button, Field } from "@/components/ui";

export default function CreatePostScreen() {
  const [uri, setUri] = useState<string | null>(null);
  const [mime, setMime] = useState<string>("image/jpeg");
  const [name, setName] = useState<string>("photo.jpg");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"post" | "story">("post");

  const isVideo = mime.startsWith("video/");
  const player = useVideoPlayer(isVideo && uri ? uri : null, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  async function pick() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("Permission needed", "Allow photo library access to continue.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      quality: 0.9,
      videoMaxDuration: 60,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setUri(asset.uri);
      const type =
        asset.mimeType ??
        (asset.type === "video" ? "video/mp4" : "image/jpeg");
      setMime(type);
      setName(
        asset.fileName ??
          (type.startsWith("video/") ? "video.mp4" : "photo.jpg"),
      );
    }
  }

  async function submit() {
    if (!uri || busy) return;
    setBusy(true);
    try {
      if (mode === "story") {
        await api.createStory({
          uri,
          name,
          type: mime,
          caption: caption.trim() || undefined,
        });
        router.back();
        return;
      }
      const { enqueueMobilePost } = await import("@/lib/upload-queue");
      enqueueMobilePost({
        uri,
        name,
        type: mime,
        caption: caption.trim() || undefined,
      });
      router.back();
    } catch (err) {
      Alert.alert(
        "Could not share",
        err instanceof ApiError ? err.message : "Try again",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{ title: mode === "story" ? "New story" : "New post" }}
      />
      <View style={styles.tabs}>
        <Button
          label="Post"
          variant={mode === "post" ? "primary" : "secondary"}
          onPress={() => setMode("post")}
        />
        <Button
          label="Story"
          variant={mode === "story" ? "primary" : "secondary"}
          onPress={() => setMode("story")}
        />
      </View>

      {uri ? (
        isVideo ? (
          <VideoView
            player={player}
            style={styles.preview}
            contentFit="contain"
            nativeControls
          />
        ) : (
          <Image source={{ uri }} style={styles.preview} contentFit="contain" />
        )
      ) : (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>Choose a photo or video</Text>
          <Button label="Pick from library" onPress={() => void pick()} />
        </View>
      )}

      <Field
        value={caption}
        onChangeText={setCaption}
        placeholder="Caption (optional)"
        style={{ marginTop: space.lg }}
      />

      <View style={styles.actions}>
        {uri ? (
          <Button
            label="Change media"
            variant="secondary"
            onPress={() => void pick()}
          />
        ) : null}
        <Button
          label={busy ? "Sharing…" : "Share"}
          onPress={() => void submit()}
          loading={busy}
          disabled={!uri}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: space.xl },
  tabs: { flexDirection: "row", gap: 8, marginBottom: space.lg },
  preview: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: "#171923",
  },
  placeholder: {
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: colors.surface,
  },
  placeholderText: { color: colors.muted, fontSize: 14 },
  actions: { marginTop: space.lg, gap: 10 },
});
