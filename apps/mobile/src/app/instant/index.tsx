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
import { router, Stack } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError, api } from "@/lib/api";
import {
  capturePhoto,
  preparePhotoForUpload,
  type CapturedPhoto,
} from "@/lib/capture-photo";
import type { InstantAudience } from "@/lib/types";
import { toast } from "@/lib/toast";
import { haptics } from "@/lib/haptics";
import { space } from "@/lib/theme";
import { useTheme } from "@/providers/theme-provider";
import { Button } from "@/components/ui";
import { ActionSheet } from "@/components/bottom-sheet";
import { RecipientPicker, type Recipient } from "@/components/recipient-picker";

/** Quick capture: one photo, then send it as a snap or share it as an instant. */
export default function InstantCaptureScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [caption, setCaption] = useState("");
  const [captionOpen, setCaptionOpen] = useState(false);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState<"snap" | "instant" | null>(null);
  const autoOpened = useRef(false);

  async function capture(source: "camera" | "library") {
    const next = await capturePhoto(source);
    if (!next) return;
    setPhoto(next);
    setCaption("");
    setCaptionOpen(false);
  }

  useEffect(() => {
    if (autoOpened.current) return;
    autoOpened.current = true;
    void capture("camera");
  }, []);

  async function shareInstant(audience: InstantAudience) {
    if (!photo || busy) return;
    setBusy("instant");
    try {
      const { url } = await api.uploadInstantMedia(
        await preparePhotoForUpload(photo),
      );
      await api.createInstant({
        mediaUrl: url,
        caption: caption.trim() || undefined,
        audience,
      });
      haptics.success();
      toast.success(
        audience === "CLOSE_FRIENDS"
          ? "Instant shared with close friends"
          : "Instant shared with followers",
      );
      router.back();
    } catch (err) {
      haptics.error();
      toast.error(
        err instanceof ApiError ? err.message : "Couldn't share instant.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function sendSnap(recipients: Recipient[]) {
    const usernames = recipients
      .map((r) => r.username)
      .filter((u): u is string => Boolean(u));
    if (!photo || busy || usernames.length === 0) return;
    setBusy("snap");
    try {
      const { url } = await api.uploadSnapMedia(
        await preparePhotoForUpload(photo),
      );
      const res = await api.sendSnap({
        mediaUrl: url,
        text: caption.trim() || undefined,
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
        err instanceof ApiError ? err.message : "Couldn't send snap.",
      );
    } finally {
      setBusy(null);
    }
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
              submitBehavior="blurAndSubmit"
            />
          ) : null}
        </KeyboardAvoidingView>
      ) : (
        <View style={styles.empty}>
          <Ionicons name="flash-outline" size={56} color="#fff" />
          <Text style={styles.emptyTitle}>Capture an instant</Text>
          <Text style={styles.emptySub}>
            Share it with your followers or close friends, or send it as a snap.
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
          </View>
        ) : null}
      </View>

      {photo ? (
        <View style={[styles.actions, { paddingBottom: insets.bottom + 12 }]}>
          <Pressable
            onPress={() => setPickerOpen(true)}
            disabled={busy !== null}
            style={({ pressed }) => [
              styles.actionBtn,
              styles.snapBtn,
              (pressed || busy === "snap") && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Ionicons name="paper-plane-outline" size={18} color="#fff" />
            <Text style={styles.actionText}>
              {busy === "snap" ? "Sending…" : "Send as snap"}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setAudienceOpen(true)}
            disabled={busy !== null}
            style={({ pressed }) => [
              styles.actionBtn,
              { backgroundColor: colors.accent },
              (pressed || busy === "instant") && styles.pressed,
            ]}
            accessibilityRole="button"
          >
            <Ionicons name="flash" size={18} color="#fff" />
            <Text style={styles.actionText}>
              {busy === "instant" ? "Sharing…" : "Share as instant"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      <ActionSheet
        visible={audienceOpen}
        onClose={() => setAudienceOpen(false)}
        title="Share instant with"
        actions={[
          {
            label: "All followers",
            icon: "people-outline",
            onPress: () => void shareInstant("FOLLOWERS"),
          },
          {
            label: "Close friends",
            icon: "star-outline",
            onPress: () => void shareInstant("CLOSE_FRIENDS"),
          },
        ]}
      />
      <RecipientPicker
        visible={pickerOpen}
        title="Send snap to"
        actionLabel="Send"
        peopleOnly
        busy={busy === "snap"}
        onClose={() => setPickerOpen(false)}
        onSubmit={(recipients) => void sendSnap(recipients)}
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
  actions: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: space.md,
    paddingTop: 12,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 24,
  },
  snapBtn: {
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  pressed: { opacity: 0.8 },
  actionText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
