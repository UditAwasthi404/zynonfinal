import { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { getActiveMention, insertMention } from "@zynon/shared";
import type { ProfileListUser } from "@zynon/shared";
import { api } from "@/lib/api";
import { colors } from "@/lib/theme";
import { haptics } from "@/lib/haptics";
import { Avatar } from "./avatar";

export function MentionBioInput({
  value,
  onChange,
  maxLength = 150,
}: {
  value: string;
  onChange: (next: string) => void;
  maxLength?: number;
}) {
  const [caret, setCaret] = useState(value.length);
  const [suggestions, setSuggestions] = useState<ProfileListUser[]>([]);
  const active = useMemo(() => getActiveMention(value, caret), [value, caret]);

  useEffect(() => {
    if (!active) {
      setSuggestions([]);
      return;
    }
    const t = setTimeout(() => {
      void api
        .searchProfiles(active.query || "a")
        .then((rows) => setSuggestions(rows.slice(0, 6)))
        .catch(() => setSuggestions([]));
    }, 140);
    return () => clearTimeout(t);
  }, [active?.query, active?.start]);

  function pick(username: string) {
    const next = insertMention(value, caret, username);
    if (!next) return;
    void haptics.select();
    onChange(next.text);
    setCaret(next.caret);
    setSuggestions([]);
  }

  return (
    <View style={styles.wrap}>
      <TextInput
        value={value}
        onChangeText={(text) => {
          onChange(text);
          setCaret(text.length);
        }}
        onSelectionChange={(e) => setCaret(e.nativeEvent.selection.end)}
        multiline
        maxLength={maxLength}
        placeholder="Write a bio — type @ to mention someone"
        placeholderTextColor={colors.muted}
        style={styles.input}
        textAlignVertical="top"
      />
      <Text style={styles.counter}>
        {value.length}/{maxLength}
      </Text>
      {suggestions.length > 0 ? (
        <View style={styles.sheet}>
          <FlatList
            keyboardShouldPersistTaps="handled"
            data={suggestions}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                onPress={() => pick(item.username)}
              >
                <Avatar uri={item.avatarUrl} name={item.username} size="sm" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.username}>@{item.username}</Text>
                  {item.fullName ? (
                    <Text style={styles.name} numberOfLines={1}>
                      {item.fullName}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            )}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  input: {
    minHeight: 110,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSoft,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  counter: {
    alignSelf: "flex-end",
    fontSize: 12,
    color: colors.muted,
    fontWeight: "600",
  },
  sheet: {
    maxHeight: 220,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowPressed: { backgroundColor: colors.surfaceSoft },
  username: { fontSize: 14, fontWeight: "700", color: colors.text },
  name: { fontSize: 12, color: colors.muted, marginTop: 1 },
});
