import { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { getActiveMention, insertMention } from "@zynon/shared";
import { api } from "@/lib/api";
import { radius, space } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Avatar } from "@/components/ui";

type Suggestion = {
  username: string;
  fullName: string | null;
  avatarUrl: string | null;
};

export function MentionField({
  value,
  onChangeText,
  style,
  ...rest
}: {
  value: string;
  onChangeText: (t: string) => void;
} & Omit<TextInputProps, "value" | "onChangeText">) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [caret, setCaret] = useState(value.length);

  useEffect(() => {
    const active = getActiveMention(value, caret);
    if (!active) {
      setSuggestions([]);
      return;
    }
    const term = active.query;
    const t = setTimeout(() => {
      void api
        .searchProfiles(term.length ? term : "a")
        .then((rows) =>
          setSuggestions(
            rows.slice(0, 6).map((r) => ({
              username: r.username,
              fullName: r.fullName,
              avatarUrl: r.avatarUrl,
            })),
          ),
        )
        .catch(() => setSuggestions([]));
    }, 180);
    return () => clearTimeout(t);
  }, [value, caret]);

  function pick(username: string) {
    const next = insertMention(value, caret, username);
    if (!next) return;
    onChangeText(next.text);
    setCaret(next.caret);
    setSuggestions([]);
  }

  return (
    <View style={{ flex: 1 }}>
      {suggestions.length > 0 ? (
        <View style={styles.dropdown}>
          <FlatList
            keyboardShouldPersistTaps="handled"
            data={suggestions}
            keyExtractor={(s) => s.username}
            style={{ maxHeight: 180 }}
            renderItem={({ item }) => (
              <Pressable style={styles.row} onPress={() => pick(item.username)}>
                <Avatar
                  uri={item.avatarUrl}
                  name={item.fullName || item.username}
                  size={32}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.user}>@{item.username}</Text>
                  {item.fullName ? (
                    <Text style={styles.name}>{item.fullName}</Text>
                  ) : null}
                </View>
              </Pressable>
            )}
          />
        </View>
      ) : null}
      <TextInput
        {...rest}
        value={value}
        onChangeText={(t) => {
          onChangeText(t);
          setCaret(t.length);
        }}
        onSelectionChange={(e) => {
          setCaret(e.nativeEvent.selection.end);
        }}
        placeholderTextColor={colors.muted}
        style={[styles.input, style]}
        autoCorrect={false}
        autoCapitalize="none"
      />
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    input: {
      minHeight: 44,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      backgroundColor: colors.bg,
      borderRadius: radius.sm,
      paddingHorizontal: 14,
      fontSize: 16,
      color: colors.text,
    },
    dropdown: {
      marginBottom: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
      borderRadius: radius.sm,
      backgroundColor: colors.surface,
      overflow: "hidden",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: space.md,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    user: { fontSize: 14, fontWeight: "700", color: colors.text },
    name: { fontSize: 12, color: colors.muted, marginTop: 1 },
  }),
);
