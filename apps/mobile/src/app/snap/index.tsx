import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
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
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError, api } from "@/lib/api";
import { toast } from "@/lib/toast";
import { haptics } from "@/lib/haptics";
import { radius, space } from "@/lib/theme";
import { useTheme } from "@/providers/theme-provider";
import { Button } from "@/components/ui";
import { RecipientPicker, type Recipient } from "@/components/recipient-picker";

const TIMERS = [3, 5, 10] as const;
const MAX_WIDTH = 1080;

async function shrink(uri: string, width?: number) {
  const ctx = ImageManipulator.manipulate(uri);
  if (width && width > MAX_WIDTH) ctx.resize({ width: MAX_WIDTH });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({
    compress: 0.8,
    format: SaveFormat.JPEG,
  });
  return saved.uri;
}

export default function SnapScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { to } = useLocalSearchParams<{ to?: string }>();
  const [photo, setPhoto] = useState<{ uri: string; width?: number } | null>(
    null,
  );
  const [caption, setCaption] = useState("");
  const [captionOpen, setCaptionOpen] = useState(false);
  const [seconds, setSeconds] = useState<(typeof TIMERS)[number]>(5);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const autoOpened = useRef(false);

  async function capture(source: "camera" | "library") {
    const perm =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast.error(
        source === "camera"
          ? "Allow camera access to take a snap."
          : "Allow photo library access to continue.",
      );
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["images"],
      quality: 0.9,
    };
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setPhoto({ uri: asset.uri, width: asset.width });
    setCaption("");
    setCaptionOpen(false);
  }

  useEffect(() => {
    if (autoOpened.current) return;
    autoOpened.current = true;
    void capture("camera");
  }, []);

  async function send(usernames: string[]) {
    if (!photo || sending || usernames.length === 0) return;
    setSending(true);
    try {
      const uri = await shrink(photo.uri, photo.width);
      const { url } = await api.uploadSnapMedia({
        uri,
        name: "snap.jpg",
        type: "image/jpeg",
      });
      const res = await api.sendSnap({
        mediaUrl: url,
        text: caption.trim() || undefined,
        durationMs: seconds * 1000,
        usernames,
      });
      haptics.success();
      if (res.failed.length > 0) {
        toast.error(
          `Couldn't send to ${res.failed.map((u) => `@${u}`).join(", ")}`,
        );
      } else {
        toast.success(
          res.sent === 1 ? "Snap sent" : `Snap sent to ${res.sent} people`,
        );
      }
      setPickerOpen(false);
      router.back();
    } catch (err) {
      haptics.error();
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Couldn't send snap. Try again.",
      );
    } finally {
      setSending(false);
    }
  }

  function onPicked(recipients: Recipient[]) {
    void send(
      recipients.map((r) => r.username).filter((u): u is string => Boolean(u)),
    );
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      {photo ? (
        <KeyboardAvoidingView
          style={StyleSheet.absoluteFill}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCaptionOpen(true)}
            accessibilityLabel="Add caption"
          >
            <Image
              source={{ uri: photo.uri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
          </Pressable>
          {captionOpen || caption ? (
            <TextInput
              value={caption}
              onChangeText={setCaption}
              autoFocus={captionOpen && !caption}
              onBlur={() => setCaptionOpen(false)}
              placeholder="Add a caption"
              placeholderTextColor="rgba(255,255,255,0.7)"
              maxLength={250}
              style={styles.caption}
              returnKeyType="done"
              blurOnSubmit
            />
          ) : null}
        </KeyboardAvoidingView>
      ) : (
        <View style={styles.empty}>
          <Ionicons name="camera-outline" size={56} color="#fff" />
          <Text style={styles.emptyTitle}>Take a snap</Text>
          <Text style={styles.emptySub}>
            Snaps can be viewed once, then they disappear.
          </Text>
          <View style={styles.emptyActions}>
            <Button
              label="Open camera"
              onPress={() => void capture("camera")}
            />
            <Button
              label="Choose from gallery"
              variant="secondary"
              onPress={() => void capture("library")}
            />
          </View>
        </View>
      )}

      <View style={[styles.topBar, { top: insets.top + 8 }]}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          style={styles.iconBtn}
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
        {photo ? (
          <View style={styles.topRight}>
            <Pressable
              onPress={() => setCaptionOpen(true)}
              hitSlop={8}
              style={styles.iconBtn}
              accessibilityLabel="Add caption"
            >
              <Ionicons name="text" size={22} color="#fff" />
            </Pressable>
            <Pressable
              onPress={() => void capture("camera")}
              hitSlop={8}
              style={styles.iconBtn}
              accessibilityLabel="Retake"
            >
              <Ionicons name="camera-reverse-outline" size={24} color="#fff" />
            </Pressable>
            <Pressable
              onPress={() => void capture("library")}
              hitSlop={8}
              style={styles.iconBtn}
              accessibilityLabel="Choose from gallery"
            >
              <Ionicons name="images-outline" size={22} color="#fff" />
            </Pressable>
          </View>
        ) : null}
      </View>

      {photo ? (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.timers}>
            <Ionicons name="timer-outline" size={18} color="#fff" />
            {TIMERS.map((s) => (
              <Pressable
                key={s}
                onPress={() => {
                  haptics.select();
                  setSeconds(s);
                }}
                style={[
                  styles.timer,
                  seconds === s && { backgroundColor: colors.accent },
                ]}
                accessibilityLabel={`View for ${s} seconds`}
                accessibilityState={{ selected: seconds === s }}
              >
                <Text style={styles.timerText}>{s}s</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => (to ? void send([to]) : setPickerOpen(true))}
            disabled={sending}
            style={({ pressed }) => [
              styles.sendBtn,
              { backgroundColor: colors.accent },
              (pressed || sending) && { opacity: 0.8 },
            ]}
            accessibilityRole="button"
          >
            <Text style={styles.sendText}>
              {sending ? "Sending…" : to ? `Send to @${to}` : "Send to"}
            </Text>
            <Ionicons name="send" size={18} color="#fff" />
          </Pressable>
        </View>
      ) : null}

      <RecipientPicker
        visible={pickerOpen}
        title="Send snap to"
        actionLabel="Send"
        peopleOnly
        busy={sending}
        onClose={() => setPickerOpen(false)}
        onSubmit={onPicked}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000" },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.xl,
    gap: 10,
  },
  emptyTitle: { color: "#fff", fontSize: 20, fontWeight: "700", marginTop: 8 },
  emptySub: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 14,
    textAlign: "center",
  },
  emptyActions: { alignSelf: "stretch", gap: 10, marginTop: 20 },
  topBar: {
    position: "absolute",
    left: space.md,
    right: space.md,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  topRight: { flexDirection: "row", gap: 10 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  caption: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "45%",
    backgroundColor: "rgba(0,0,0,0.55)",
    color: "#fff",
    fontSize: 17,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: space.lg,
    paddingVertical: 10,
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.md,
    paddingTop: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  timers: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  timer: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  timerText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  sendBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
  },
  sendText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
