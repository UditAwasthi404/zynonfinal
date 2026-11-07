import { Text, StyleSheet } from "react-native";
import { router } from "expo-router";
import { tokenizeCaption } from "@zynon/shared";
import { colors } from "@/lib/theme";
import { haptics } from "@/lib/haptics";

export function BioText({
  bio,
  style,
}: {
  bio: string;
  style?: object;
}) {
  const tokens = tokenizeCaption(bio);
  return (
    <Text style={[styles.bio, style]}>
      {tokens.map((token, i) => {
        if (token.type === "mention") {
          return (
            <Text
              key={`${token.username}-${i}`}
              style={styles.mention}
              onPress={() => {
                void haptics.select();
                router.push(`/u/${token.username}`);
              }}
            >
              {token.value}
            </Text>
          );
        }
        if (token.type === "hashtag") {
          return (
            <Text key={`${token.tag}-${i}`} style={styles.mention}>
              {token.value}
            </Text>
          );
        }
        return <Text key={`t-${i}`}>{token.value}</Text>;
      })}
    </Text>
  );
}

const styles = StyleSheet.create({
  bio: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  mention: {
    color: colors.accentText,
    fontWeight: "600",
  },
});
