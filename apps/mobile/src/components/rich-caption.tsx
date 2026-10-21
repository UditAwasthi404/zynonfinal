import { Text, StyleSheet } from "react-native";
import { router, type Href } from "expo-router";
import { tokenizeCaption } from "@zynon/shared";
import { makeStyles } from "@/providers/theme-provider";

export function RichCaption({
  caption,
  author,
}: {
  caption: string;
  author?: string | null;
}) {
  const styles = useStyles();
  const tokens = tokenizeCaption(caption);
  return (
    <Text style={styles.caption}>
      {author ? <Text style={styles.author}>{author} </Text> : null}
      {tokens.map((t, i) => {
        if (t.type === "text") {
          return (
            <Text key={i} style={styles.body}>
              {t.value}
            </Text>
          );
        }
        if (t.type === "mention") {
          return (
            <Text
              key={i}
              style={styles.link}
              onPress={() => router.push(`/user/${t.username}`)}
            >
              {t.value}
            </Text>
          );
        }
        return (
          <Text
            key={i}
            style={styles.link}
            onPress={() =>
              router.push(
                `/tag/${encodeURIComponent(t.tag)}` as unknown as Href,
              )
            }
          >
            {t.value}
          </Text>
        );
      })}
    </Text>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    caption: {
      paddingHorizontal: 16,
      paddingTop: 6,
      fontSize: 14,
      lineHeight: 20,
    },
    author: { fontWeight: "700", color: colors.text },
    body: { fontWeight: "400", color: colors.text },
    link: { fontWeight: "600", color: colors.accent },
  }),
);
