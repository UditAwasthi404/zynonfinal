import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Redirect, router, Stack } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ApiError, api } from "@/lib/api";
import { colors } from "@/lib/theme";
import { haptics } from "@/lib/haptics";
import { useAuth } from "@/providers/auth-provider";
import { Avatar } from "@/components/profile/avatar";
import { MentionBioInput } from "@/components/profile/mention-bio-input";
import { PressableScale } from "@/components/ui/pressable-scale";

export default function EditProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, loading, refreshUser } = useAuth();
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setUsername(user.username);
    setFullName(user.fullName ?? "");
    setBio(user.bio ?? "");
    setAvatarUrl(user.avatarUrl);
  }, [user]);

  if (!loading && !user) return <Redirect href="/login" />;
  if (!user) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  async function pickAvatar() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo library permission is required");
      void haptics.warn();
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setAvatarBusy(true);
    setError(null);
    void haptics.tap();
    try {
      const updated = await api.uploadAvatar(
        asset.uri,
        asset.mimeType ?? "image/jpeg",
        asset.fileName ?? "avatar.jpg",
      );
      setAvatarUrl(updated.avatarUrl);
      await refreshUser();
      void haptics.success();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload photo");
      void haptics.warn();
    } finally {
      setAvatarBusy(false);
    }
  }

  async function clearAvatar() {
    setAvatarBusy(true);
    try {
      await api.removeAvatar();
      setAvatarUrl(null);
      await refreshUser();
      void haptics.success();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove photo");
      void haptics.warn();
    } finally {
      setAvatarBusy(false);
    }
  }

  async function onSave() {
    setPending(true);
    setError(null);
    try {
      const updated = await api.updateProfile({
        username: username.trim(),
        fullName: fullName.trim(),
        bio: bio.trim(),
      });
      await refreshUser();
      void haptics.success();
      router.replace(`/u/${updated.username}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save profile");
      void haptics.warn();
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={[styles.bar, { paddingTop: Math.max(insets.top, 12) }]}>
          <PressableScale haptic="tap" onPress={() => router.back()} style={styles.barBtn}>
            <Text style={styles.barBtnText}>Cancel</Text>
          </PressableScale>
          <Text style={styles.barTitle}>Edit profile</Text>
          <PressableScale
            haptic="success"
            disabled={pending}
            onPress={() => void onSave()}
            style={styles.barBtn}
          >
            <Text style={[styles.barBtnText, styles.save]}>{pending ? "…" : "Done"}</Text>
          </PressableScale>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View entering={FadeInDown.springify()} style={styles.avatarBlock}>
            <Avatar uri={avatarUrl} name={fullName || username} size="xl" ring />
            <View style={styles.avatarActions}>
              <PressableScale
                haptic="tap"
                disabled={avatarBusy}
                onPress={() => void pickAvatar()}
                style={styles.chip}
              >
                <Text style={styles.chipText}>
                  {avatarBusy ? "Uploading…" : "Change photo"}
                </Text>
              </PressableScale>
              {avatarUrl ? (
                <PressableScale
                  haptic="warn"
                  disabled={avatarBusy}
                  onPress={() => void clearAvatar()}
                  style={styles.chipGhost}
                >
                  <Text style={styles.chipGhostText}>Remove</Text>
                </PressableScale>
              ) : null}
            </View>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(60).springify()} style={styles.field}>
            <Text style={styles.label}>Username</Text>
            <TextInput
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={30}
              style={styles.input}
            />
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(100).springify()} style={styles.field}>
            <Text style={styles.label}>Name</Text>
            <TextInput
              value={fullName}
              onChangeText={setFullName}
              maxLength={80}
              style={styles.input}
            />
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(140).springify()} style={styles.field}>
            <Text style={styles.label}>Bio</Text>
            <MentionBioInput value={bio} onChange={setBio} />
            <Text style={styles.hint}>Mention people with @username</Text>
          </Animated.View>

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  barTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  barBtn: { paddingHorizontal: 8, paddingVertical: 8, minWidth: 64 },
  barBtnText: { fontSize: 15, fontWeight: "600", color: colors.muted },
  save: { color: colors.accentText, textAlign: "right" },
  content: { padding: 20, gap: 18, paddingBottom: 48 },
  avatarBlock: { alignItems: "center", gap: 12, marginBottom: 4 },
  avatarActions: { flexDirection: "row", gap: 8 },
  chip: {
    backgroundColor: colors.surfaceSoft,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipText: { fontWeight: "700", color: colors.accentText, fontSize: 13 },
  chipGhost: { paddingHorizontal: 12, paddingVertical: 8 },
  chipGhostText: { fontWeight: "600", color: colors.danger, fontSize: 13 },
  field: { gap: 8 },
  label: { fontSize: 13, fontWeight: "700", color: colors.muted },
  input: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSoft,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.text,
  },
  hint: { fontSize: 12, color: colors.muted },
  error: { color: colors.danger, fontWeight: "600", fontSize: 14 },
});
