import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/lib/api";
import { mediaUrl } from "@/lib/config";
import type { InstantItem } from "@/lib/types";
import { fonts, grad, radius } from "@/lib/theme";
import { haptics } from "@/lib/haptics";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { InstantsViewer } from "./instants-viewer";

const STACK_TILT = ["-8deg", "4deg", "-2deg"];

/** Home card: one tap to capture, plus friends' unseen instants. */
export function InstantsWidget() {
  const styles = useStyles();
  const { colors } = useTheme();
  const [feed, setFeed] = useState<InstantItem[]>([]);
  const [mine, setMine] = useState<InstantItem[]>([]);
  const [viewing, setViewing] = useState<InstantItem[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      void api
        .instantsFeed()
        .then(setFeed)
        .catch(() => undefined);
      void api
        .myInstants()
        .then(setMine)
        .catch(() => undefined);
    }, []),
  );

  const authors = [...new Set(feed.map((i) => i.user.username))];
  const myViews = mine.reduce((sum, i) => sum + (i.viewsCount ?? 0), 0);
  const stack = feed.slice(-3);

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.headLeft}>
          <Text style={styles.kicker}>Instants</Text>
          {feed.length > 0 ? <View style={styles.dot} /> : null}
        </View>
        {mine.length > 0 ? (
          <Text style={styles.headMeta}>
            {mine.length === 1 ? "Your instant" : `${mine.length} instants`} ·
            seen by {myViews}
          </Text>
        ) : null}
      </View>

      <View style={styles.row}>
        <Pressable
          onPress={() => {
            haptics.tap();
            router.push("/instant");
          }}
          style={({ pressed }) => [styles.capture, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Capture an instant"
        >
          <LinearGradient
            colors={[...grad.primary]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.shutter}
          >
            <Ionicons name="camera" size={22} color="#fff" />
          </LinearGradient>
          <Text style={styles.captureText}>Capture</Text>
        </Pressable>

        <Pressable
          onPress={() => feed.length > 0 && setViewing(feed)}
          disabled={feed.length === 0}
          style={({ pressed }) => [styles.inbox, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={
            feed.length > 0
              ? `View ${feed.length} new instants`
              : "No new instants"
          }
        >
          {stack.length > 0 ? (
            <View style={styles.stack}>
              {stack.map((i, n) => (
                <Image
                  key={i.id}
                  source={{ uri: mediaUrl(i.imageUrl) }}
                  style={[
                    styles.thumb,
                    { left: n * 10, transform: [{ rotate: STACK_TILT[n]! }] },
                  ]}
                  contentFit="cover"
                  blurRadius={12}
                />
              ))}
            </View>
          ) : (
            <View style={styles.emptyIcon}>
              <Ionicons name="flash-outline" size={20} color={colors.muted} />
            </View>
          )}
          <View style={styles.inboxMeta}>
            <Text style={styles.inboxTitle} numberOfLines={1}>
              {feed.length > 0
                ? `${feed.length} new instant${feed.length === 1 ? "" : "s"}`
                : "No new instants"}
            </Text>
            <Text style={styles.inboxSub} numberOfLines={2}>
              {feed.length > 0
                ? `From ${authors.slice(0, 2).join(", ")}${
                    authors.length > 2 ? ` +${authors.length - 2}` : ""
                  }`
                : "Snap a quick photo for your followers or close friends."}
            </Text>
          </View>
          {feed.length > 0 ? (
            <Ionicons name="chevron-forward" size={16} color={colors.muted} />
          ) : null}
        </Pressable>
      </View>

      <InstantsViewer
        items={viewing}
        onClose={(seenIds) => {
          setViewing(null);
          const seen = new Set(seenIds);
          setFeed((prev) => prev.filter((i) => !seen.has(i.id)));
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors, resolved) =>
  StyleSheet.create({
    card: {
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      overflow: "hidden",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: resolved === "dark" ? 0.4 : 0.05,
      shadowRadius: 14,
      elevation: resolved === "dark" ? 0 : 1,
    },
    head: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 14,
      paddingTop: 12,
    },
    headLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
    kicker: {
      fontFamily: fonts.monoBold,
      fontSize: 11,
      letterSpacing: 1.3,
      textTransform: "uppercase",
      color: colors.text,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.like,
    },
    headMeta: { fontFamily: fonts.bodySemi, fontSize: 11, color: colors.muted },
    row: { flexDirection: "row", gap: 10, padding: 14 },
    capture: {
      width: 76,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 10,
      borderRadius: 14,
      backgroundColor: colors.soft,
    },
    shutter: {
      width: 46,
      height: 46,
      borderRadius: 23,
      alignItems: "center",
      justifyContent: "center",
    },
    captureText: {
      fontFamily: fonts.bodySemi,
      fontSize: 11,
      color: colors.text,
    },
    inbox: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pressed: { opacity: 0.75 },
    stack: { width: 64, height: 66 },
    thumb: {
      position: "absolute",
      top: 4,
      width: 42,
      height: 58,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: colors.surface,
      backgroundColor: colors.media,
    },
    emptyIcon: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.soft,
    },
    inboxMeta: { flex: 1 },
    inboxTitle: {
      fontFamily: fonts.bodySemi,
      fontSize: 13,
      color: colors.text,
    },
    inboxSub: {
      marginTop: 2,
      fontFamily: fonts.body,
      fontSize: 12,
      color: colors.muted,
    },
  }),
);
