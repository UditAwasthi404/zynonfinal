import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { router, Stack } from "expo-router";
import { api } from "@/lib/api";
import type {
  AudienceOption,
  FollowRequestItem,
  ListedUser,
  UserSettings,
} from "@/lib/types";
import { fonts, space, type } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { useTheme, type ThemeMode , makeStyles } from "@/providers/theme-provider";
import { Avatar, Button, Field, Loading } from "@/components/ui";
import { API_URL } from "@/lib/config";
import { toast } from "@/lib/toast";

const DM_OPTIONS: { value: AudienceOption; label: string }[] = [
  { value: "EVERYONE", label: "Everyone" },
  { value: "FOLLOWERS", label: "Followers" },
  { value: "FOLLOWING", label: "People you follow" },
  { value: "OFF", label: "Off" },
];

export default function SettingsScreen() {
  const styles = useStyles();
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [requests, setRequests] = useState<FollowRequestItem[]>([]);
  const [closeFriends, setCloseFriends] = useState<ListedUser[]>([]);
  const [favorites, setFavorites] = useState<ListedUser[]>([]);
  const [blocked, setBlocked] = useState<ListedUser[]>([]);
  const [muted, setMuted] = useState<ListedUser[]>([]);
  const [restricted, setRestricted] = useState<ListedUser[]>([]);
  const [cfInput, setCfInput] = useState("");
  const [favInput, setFavInput] = useState("");
  const [blockInput, setBlockInput] = useState("");
  const [muteInput, setMuteInput] = useState("");
  const [restrictInput, setRestrictInput] = useState("");
  const [hiddenWords, setHiddenWords] = useState<
    Array<{ id: string; word: string }>
  >([]);
  const [hiddenInput, setHiddenInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, fr, cf, fav, bl, mu, re, hw] = await Promise.all([
        api.getSettings(),
        api.listFollowRequests().catch(() => [] as FollowRequestItem[]),
        api.listCloseFriends().catch(() => [] as ListedUser[]),
        api.listFavorites().catch(() => [] as ListedUser[]),
        api.listBlocked().catch(() => [] as ListedUser[]),
        api.listMuted().catch(() => [] as ListedUser[]),
        api.listRestricted().catch(() => [] as ListedUser[]),
        api.listHiddenWords().catch(() => [] as Array<{ id: string; word: string }>),
      ]);
      setSettings(s);
      setRequests(fr);
      setCloseFriends(cf);
      setFavorites(fav);
      setBlocked(bl);
      setMuted(mu);
      setRestricted(re);
      setHiddenWords(hw);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function patch(partial: Partial<UserSettings>) {
    if (!settings || saving) return;
    setSaving(true);
    const prev = settings;
    setSettings({ ...settings, ...partial });
    try {
      const next = await api.updateSettings(partial);
      setSettings(next);
    } catch {
      setSettings(prev);
      toast.error("Couldn’t save settings. Try again in a moment.");
    } finally {
      setSaving(false);
    }
  }

  function cycleDmAudience() {
    if (!settings) return;
    const idx = DM_OPTIONS.findIndex(
      (o) => o.value === settings.allowMessageRequestsFrom,
    );
    const next = DM_OPTIONS[(idx + 1) % DM_OPTIONS.length]!;
    void patch({ allowMessageRequestsFrom: next.value });
  }

  if (loading || !settings) return <Loading />;

  const dmLabel =
    DM_OPTIONS.find((o) => o.value === settings.allowMessageRequestsFrom)
      ?.label ?? settings.allowMessageRequestsFrom;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "Settings" }} />

      <Text style={styles.section}>Account</Text>
      <Text style={styles.row}>Signed in as @{user?.username}</Text>
      <Text style={styles.row}>{user?.email}</Text>

      <Text style={[styles.section, { marginTop: 24 }]}>Appearance</Text>
      <View style={styles.themeRow}>
        {(["dark", "light", "system"] as ThemeMode[]).map((mode) => {
          const active = theme === mode;
          return (
            <Pressable
              key={mode}
              onPress={() => setTheme(mode)}
              style={[styles.themeChip, active && styles.themeChipActive]}
            >
              <Text
                style={[
                  styles.themeChipText,
                  active && styles.themeChipTextActive,
                ]}
              >
                {mode}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.section, { marginTop: 24 }]}>Privacy</Text>
      <ToggleRow
        label="Private account"
        value={settings.isPrivate}
        onChange={(v) => void patch({ isPrivate: v })}
      />
      <ToggleRow
        label="Show activity status"
        value={settings.showActivityStatus}
        onChange={(v) => void patch({ showActivityStatus: v })}
      />
      <ToggleRow
        label="Hide read receipts"
        value={Boolean(settings.hideReadReceipts)}
        onChange={(v) => void patch({ hideReadReceipts: v })}
      />
      <ToggleRow
        label="Closed captions"
        value={settings.captionsEnabled !== false}
        onChange={(v) => void patch({ captionsEnabled: v })}
      />
      <ToggleRow
        label="Quiet mode (24h)"
        value={Boolean(
          settings.quietModeUntil &&
            new Date(settings.quietModeUntil).getTime() > Date.now(),
        )}
        onChange={(v) =>
          void patch({
            quietModeUntil: v
              ? new Date(Date.now() + 24 * 3600_000).toISOString()
              : null,
          })
        }
      />
      <ToggleRow
        label="Take a Break reminders"
        value={Boolean(settings.takeABreakReminders)}
        onChange={(v) => void patch({ takeABreakReminders: v })}
      />
      <ToggleRow
        label="AI creation assist"
        value={Boolean(settings.aiAssistEnabled)}
        onChange={(v) => void patch({ aiAssistEnabled: v })}
      />
      <ToggleRow
        label="Limit interactions"
        value={settings.limitInteractions}
        onChange={(v) => void patch({ limitInteractions: v })}
      />
      <Pressable style={styles.cycleRow} onPress={cycleDmAudience}>
        <View style={{ flex: 1 }}>
          <Text style={styles.toggleLabel}>Message requests from</Text>
          <Text style={styles.cycleValue}>{dmLabel}</Text>
        </View>
        <Text style={styles.cycleHint}>Tap to change</Text>
      </Pressable>

      {requests.length > 0 ? (
        <>
          <Text style={[styles.section, { marginTop: 24 }]}>
            Follow requests
          </Text>
          {requests.map((r) => (
            <View key={r.id} style={styles.requestRow}>
              <Pressable
                style={styles.requestUser}
                onPress={() => router.push(`/user/${r.user.username}`)}
              >
                <Avatar
                  uri={r.user.avatarUrl}
                  name={r.user.fullName || r.user.username}
                  size={40}
                />
                <Text style={styles.requestName}>@{r.user.username}</Text>
              </Pressable>
              <Button
                label="Accept"
                onPress={() =>
                  void api.acceptFollowRequest(r.id).then(() =>
                    setRequests((prev) => prev.filter((x) => x.id !== r.id)),
                  )
                }
              />
              <Button
                label="Decline"
                variant="secondary"
                onPress={() =>
                  void api.declineFollowRequest(r.id).then(() =>
                    setRequests((prev) => prev.filter((x) => x.id !== r.id)),
                  )
                }
              />
            </View>
          ))}
        </>
      ) : null}

      <Text style={[styles.section, { marginTop: 24 }]}>Close friends</Text>
      <View style={styles.addRow}>
        <Field
          value={cfInput}
          onChangeText={setCfInput}
          placeholder="Username"
          autoCapitalize="none"
          style={{ flex: 1 }}
        />
        <Button
          label="Add"
          size="sm"
          onPress={() => {
            const u = cfInput.trim().replace(/^@/, "");
            if (!u) return;
            void api.addCloseFriend(u).then(() => {
              setCfInput("");
              return api.listCloseFriends().then(setCloseFriends);
            });
          }}
        />
      </View>
      {closeFriends.map((u) => (
        <View key={u.id} style={styles.listRow}>
          <Pressable
            style={styles.requestUser}
            onPress={() => router.push(`/user/${u.username}`)}
          >
            <Avatar uri={u.avatarUrl} name={u.fullName || u.username} size={36} />
            <Text style={styles.requestName}>@{u.username}</Text>
          </Pressable>
          <Button
            label="Remove"
            variant="ghost"
            size="sm"
            onPress={() =>
              void api.removeCloseFriend(u.username).then(() =>
                setCloseFriends((prev) => prev.filter((x) => x.id !== u.id)),
              )
            }
          />
        </View>
      ))}

      <Text style={[styles.section, { marginTop: 24 }]}>Favorites</Text>
      <View style={styles.addRow}>
        <Field
          value={favInput}
          onChangeText={setFavInput}
          placeholder="Username"
          autoCapitalize="none"
          style={{ flex: 1 }}
        />
        <Button
          label="Add"
          size="sm"
          onPress={() => {
            const u = favInput.trim().replace(/^@/, "");
            if (!u) return;
            void api.addFavorite(u).then(() => {
              setFavInput("");
              return api.listFavorites().then(setFavorites);
            });
          }}
        />
      </View>
      {favorites.map((u) => (
        <View key={u.id} style={styles.listRow}>
          <Pressable
            style={styles.requestUser}
            onPress={() => router.push(`/user/${u.username}`)}
          >
            <Avatar uri={u.avatarUrl} name={u.fullName || u.username} size={36} />
            <Text style={styles.requestName}>@{u.username}</Text>
          </Pressable>
          <Button
            label="Remove"
            variant="ghost"
            size="sm"
            onPress={() =>
              void api.removeFavorite(u.username).then(() =>
                setFavorites((prev) => prev.filter((x) => x.id !== u.id)),
              )
            }
          />
        </View>
      ))}

      <Text style={[styles.section, { marginTop: 24 }]}>Blocked</Text>
      <View style={styles.addRow}>
        <Field
          value={blockInput}
          onChangeText={setBlockInput}
          placeholder="Username"
          autoCapitalize="none"
          style={{ flex: 1 }}
        />
        <Button
          label="Block"
          size="sm"
          onPress={() => {
            const u = blockInput.trim().replace(/^@/, "");
            if (!u) return;
            void api.blockUser(u).then(() => {
              setBlockInput("");
              return api.listBlocked().then(setBlocked);
            });
          }}
        />
      </View>
      {blocked.map((u) => (
        <View key={u.id} style={styles.listRow}>
          <Text style={styles.requestName}>@{u.username}</Text>
          <Button
            label="Unblock"
            variant="ghost"
            size="sm"
            onPress={() =>
              void api.unblockUser(u.username).then(() =>
                setBlocked((prev) => prev.filter((x) => x.id !== u.id)),
              )
            }
          />
        </View>
      ))}

      <Text style={[styles.section, { marginTop: 24 }]}>Muted</Text>
      <View style={styles.addRow}>
        <Field
          value={muteInput}
          onChangeText={setMuteInput}
          placeholder="Username"
          autoCapitalize="none"
          style={{ flex: 1 }}
        />
        <Button
          label="Mute"
          size="sm"
          onPress={() => {
            const u = muteInput.trim().replace(/^@/, "");
            if (!u) return;
            void api.muteUser(u).then(() => {
              setMuteInput("");
              return api.listMuted().then(setMuted);
            });
          }}
        />
      </View>
      {muted.map((u) => (
        <View key={u.id} style={styles.listRow}>
          <Text style={styles.requestName}>@{u.username}</Text>
          <Button
            label="Unmute"
            variant="ghost"
            size="sm"
            onPress={() =>
              void api.unmuteUser(u.username).then(() =>
                setMuted((prev) => prev.filter((x) => x.id !== u.id)),
              )
            }
          />
        </View>
      ))}

      <Text style={[styles.section, { marginTop: 24 }]}>Restricted</Text>
      <View style={styles.addRow}>
        <Field
          value={restrictInput}
          onChangeText={setRestrictInput}
          placeholder="Username"
          autoCapitalize="none"
          style={{ flex: 1 }}
        />
        <Button
          label="Restrict"
          size="sm"
          onPress={() => {
            const u = restrictInput.trim().replace(/^@/, "");
            if (!u) return;
            void api.restrictUser(u).then(() => {
              setRestrictInput("");
              return api.listRestricted().then(setRestricted);
            });
          }}
        />
      </View>
      {restricted.map((u) => (
        <View key={u.id} style={styles.listRow}>
          <Text style={styles.requestName}>@{u.username}</Text>
          <Button
            label="Remove"
            variant="ghost"
            size="sm"
            onPress={() =>
              void api.unrestrictUser(u.username).then(() =>
                setRestricted((prev) => prev.filter((x) => x.id !== u.id)),
              )
            }
          />
        </View>
      ))}

      <Text style={[styles.section, { marginTop: 24 }]}>Hidden Words</Text>
      <View style={styles.addRow}>
        <Field
          value={hiddenInput}
          onChangeText={setHiddenInput}
          placeholder="Word or phrase"
          style={{ flex: 1 }}
        />
        <Button
          label="Add"
          size="sm"
          onPress={() => {
            const w = hiddenInput.trim();
            if (!w) return;
            void api.addHiddenWord(w).then(() => {
              setHiddenInput("");
              return api.listHiddenWords().then(setHiddenWords);
            });
          }}
        />
      </View>
      {hiddenWords.map((w) => (
        <View key={w.id} style={styles.listRow}>
          <Text style={styles.requestName}>{w.word}</Text>
          <Button
            label="Remove"
            variant="ghost"
            size="sm"
            onPress={() =>
              void api.removeHiddenWord(w.word).then(() =>
                setHiddenWords((prev) => prev.filter((x) => x.id !== w.id)),
              )
            }
          />
        </View>
      ))}

      <Text style={[styles.section, { marginTop: 24 }]}>More</Text>
      <View style={styles.actions}>
        <Button
          label="Your algorithm"
          variant="secondary"
          onPress={() => router.push("/algorithm" as never)}
        />
        <Button
          label="Channels"
          variant="secondary"
          onPress={() => router.push("/channels" as never)}
        />
        <Button
          label="Map"
          variant="secondary"
          onPress={() => router.push("/map" as never)}
        />
        <Button
          label="Shop"
          variant="secondary"
          onPress={() => router.push("/shop" as never)}
        />
        <Button
          label="QR code"
          variant="secondary"
          onPress={() => router.push("/qr" as never)}
        />
        <Button
          label="Verified"
          variant="secondary"
          onPress={() => router.push("/verified" as never)}
        />
        <Button
          label="Editor"
          variant="secondary"
          onPress={() => router.push("/editor" as never)}
        />
        <Button
          label="Insights"
          variant="secondary"
          onPress={() => router.push("/insights" as never)}
        />
        <Button
          label="Messages"
          variant="secondary"
          onPress={() => router.push("/messages")}
        />
      </View>

      <Text style={[styles.section, { marginTop: 24 }]}>App</Text>
      <Text style={styles.meta}>API: {API_URL}</Text>

      <View style={styles.actions}>
        <Button
          label="Log out"
          variant="danger"
          onPress={() => {
            Alert.alert("Log out?", undefined, [
              { text: "Cancel", style: "cancel" },
              {
                text: "Log out",
                style: "destructive",
                onPress: () => {
                  void logout().then(() => router.replace("/(auth)/login"));
                },
              },
            ]);
          }}
        />
      </View>
    </ScrollView>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.toggleRow}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.soft, true: colors.accent }}
        thumbColor={colors.white}
        ios_backgroundColor={colors.soft}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    content: { padding: space.xl, paddingBottom: 48 },
    section: {
      ...type.overline,
      color: colors.muted,
      marginBottom: 8,
    },
    themeRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
    themeChip: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      alignItems: "center",
    },
    themeChipActive: {
      borderColor: colors.accent,
      backgroundColor: colors.accentSoft,
    },
    themeChipText: {
      fontFamily: fonts.monoBold,
      fontSize: 11,
      letterSpacing: 0.8,
      textTransform: "uppercase",
      color: colors.muted,
    },
    themeChipTextActive: { color: colors.accent },
    row: {
      fontSize: 15,
      fontFamily: fonts.body,
      color: colors.text,
      marginBottom: 4,
    },
    meta: { fontSize: 13, color: colors.muted, marginBottom: 6, lineHeight: 18 },
    toggleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    toggleLabel: { fontSize: 15, color: colors.text, flex: 1, paddingRight: 12 },
    cycleRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
      gap: 8,
    },
    cycleValue: { marginTop: 2, fontSize: 13, color: colors.accent },
    cycleHint: { fontSize: 12, color: colors.muted },
    requestRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 10,
    },
    requestUser: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    requestName: { fontSize: 14, color: colors.text, fontWeight: "500" },
    addRow: { flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 10 },
    listRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 8,
    },
    actions: { marginTop: 28, gap: 10 },
  }),
);
