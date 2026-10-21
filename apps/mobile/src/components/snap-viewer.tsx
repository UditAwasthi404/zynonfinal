import { useEffect, useEffectEvent, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { mediaUrl } from "@/lib/config";

export type OpenedSnap = {
  mediaUrl: string;
  text: string | null;
  durationMs: number;
};

/** Full-screen, timed, tap-to-dismiss viewer for a snap that was just opened. */
export function SnapViewer({
  snap,
  onClose,
}: {
  snap: OpenedSnap | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));
  const finish = useEffectEvent(onClose);

  useEffect(() => {
    if (!snap) return;
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: snap.durationMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    anim.start(({ finished }) => {
      if (finished) finish();
    });
    return () => anim.stop();
  }, [snap, progress]);

  return (
    <Modal
      visible={snap !== null}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Pressable
        style={styles.screen}
        onPress={onClose}
        accessibilityLabel="Close snap"
      >
        {snap ? (
          <>
            <Image
              source={{ uri: mediaUrl(snap.mediaUrl) }}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
            />
            {snap.text ? <Text style={styles.caption}>{snap.text}</Text> : null}
          </>
        ) : null}
        <View style={[styles.track, { top: insets.top + 8 }]}>
          <Animated.View
            style={[
              styles.fill,
              {
                width: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0%", "100%"],
                }),
              },
            ]}
          />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000", justifyContent: "center" },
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
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  track: {
    position: "absolute",
    left: 12,
    right: 12,
    height: 3,
    borderRadius: 2,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  fill: { height: "100%", backgroundColor: "#fff" },
});
