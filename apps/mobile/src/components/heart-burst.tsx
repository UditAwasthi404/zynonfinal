import { useEffect, useRef } from "react";
import { Animated, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

/**
 * Instagram-style double-tap heart: springs in, holds, then floats up and
 * fades. Re-runs whenever `trigger` changes (pass a counter or timestamp).
 */
export function HeartBurst({
  trigger,
  size = 96,
  color = "#fff",
}: {
  trigger: number;
  size?: number;
  color?: string;
}) {
  const scale = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!trigger) return;
    scale.setValue(0.2);
    opacity.setValue(1);
    lift.setValue(0);
    const anim = Animated.sequence([
      Animated.spring(scale, {
        toValue: 1,
        friction: 4,
        tension: 160,
        useNativeDriver: true,
      }),
      Animated.delay(180),
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 260,
          useNativeDriver: true,
        }),
        Animated.timing(lift, {
          toValue: -40,
          duration: 260,
          useNativeDriver: true,
        }),
      ]),
    ]);
    anim.start();
    return () => anim.stop();
  }, [trigger, scale, opacity, lift]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        styles.center,
        { opacity, transform: [{ translateY: lift }, { scale }] },
      ]}
    >
      <Ionicons
        name="heart"
        size={size}
        color={color}
        style={styles.shadow}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  shadow: {
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 2 },
  },
});
