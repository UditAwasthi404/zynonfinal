import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { fonts, grad, hit, radius, shadow, type } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { cld } from "@/lib/config";
import { ZynonMark } from "./zynon-mark";

export function Screen({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const styles = useStyles();
  return <View style={[styles.screen, style]}>{children}</View>;
}

export function Title({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <Text style={styles.title}>{children}</Text>;
}

export function Subtitle({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <Text style={styles.subtitle}>{children}</Text>;
}

export function LogoWordmark() {
  const styles = useStyles();
  return <Text style={styles.logo}>Zynon</Text>;
}

export function Kicker({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <Text style={styles.kicker}>{children}</Text>;
}

export function Panel({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const styles = useStyles();
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  loading,
  size = "md",
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  loading?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const sizeStyle =
    size === "sm" ? styles.btnSm : size === "lg" ? styles.btnLg : styles.btnMd;

  if (variant === "primary") {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled || loading}
        style={({ pressed }) => [
          styles.btnShell,
          sizeStyle,
          (disabled || loading) && { opacity: 0.4 },
          pressed && { transform: [{ scale: 0.97 }] },
        ]}
      >
        <LinearGradient
          colors={[...grad.primary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.btnGradient, sizeStyle, shadow.accent]}
        >
          {loading ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={[styles.btnText, size === "sm" && { fontSize: 12 }]}>
              {label}
            </Text>
          )}
        </LinearGradient>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        sizeStyle,
        variant === "secondary" && styles.btnSecondary,
        variant === "ghost" && styles.btnGhost,
        variant === "danger" && styles.btnDanger,
        (disabled || loading) && { opacity: 0.4 },
        pressed && { opacity: 0.88, transform: [{ scale: 0.97 }] },
      ]}
    >
      {loading ? (
        <ActivityIndicator
          color={variant === "danger" ? colors.white : colors.accent}
        />
      ) : (
        <Text
          style={[
            styles.btnText,
            size === "sm" && { fontSize: 12 },
            variant === "secondary" && { color: colors.text },
            variant === "ghost" && { color: colors.text },
            variant === "danger" && { color: colors.white },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  ...props
}: TextInputProps & { label?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        {...props}
        style={[styles.input, props.style]}
      />
    </View>
  );
}

export function Avatar({
  uri,
  name,
  size = 40,
}: {
  uri?: string | null;
  name: string;
  size?: number;
}) {
  const { colors } = useTheme();
  const initial = (name.trim()[0] || "?").toUpperCase();
  if (uri) {
    return (
      <Image
        source={{ uri: cld(uri, { w: size * 3 }) }}
        recyclingKey={uri}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.soft,
        }}
        contentFit="cover"
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.accentSoft,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: colors.accent,
          fontFamily: fonts.bodyBold,
          fontWeight: "700",
          fontSize: size * 0.38,
        }}
      >
        {initial}
      </Text>
    </View>
  );
}

export function Empty({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <ZynonMark size={36} color={colors.muted} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.loading}>
      <ZynonMark size={48} color={colors.accent} />
      {label ? <Text style={styles.loadingLabel}>{label}</Text> : null}
      <ActivityIndicator color={colors.accent} style={{ marginTop: 16 }} />
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    title: {
      ...type.title,
      color: colors.text,
    },
    subtitle: {
      marginTop: 6,
      ...type.callout,
      color: colors.muted,
    },
    logo: {
      ...type.logo,
      color: colors.text,
    },
    kicker: {
      ...type.overline,
      color: colors.muted,
    },
    panel: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: "hidden",
    },
    btnShell: {
      borderRadius: radius.sm,
      overflow: "hidden",
    },
    btnGradient: {
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.15)",
    },
    btn: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.sm,
    },
    btnSm: { minHeight: 32, paddingHorizontal: 14, borderRadius: 8 },
    btnMd: { minHeight: 40, paddingHorizontal: 16, borderRadius: 10 },
    btnLg: { minHeight: 44, paddingHorizontal: 20, borderRadius: 12 },
    btnSecondary: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    btnGhost: { backgroundColor: "transparent" },
    btnDanger: {
      backgroundColor: colors.danger,
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.15)",
    },
    btnText: {
      color: colors.white,
      fontFamily: fonts.bodySemi,
      fontSize: 13,
      fontWeight: "600",
      letterSpacing: -0.13,
    },
    fieldWrap: { gap: 8 },
    fieldLabel: {
      ...type.overline,
      letterSpacing: 1.1,
      color: colors.muted,
    },
    input: {
      minHeight: hit,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      borderRadius: radius.sm,
      paddingHorizontal: 14,
      fontSize: 15,
      fontFamily: fonts.body,
      color: colors.text,
    },
    empty: {
      paddingVertical: 56,
      paddingHorizontal: 32,
      alignItems: "center",
    },
    emptyIcon: {
      width: 64,
      height: 64,
      borderRadius: 999,
      backgroundColor: colors.soft,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyTitle: {
      ...type.headline,
      color: colors.text,
      textAlign: "center",
    },
    emptySub: {
      marginTop: 8,
      ...type.callout,
      color: colors.muted,
      textAlign: "center",
      maxWidth: 260,
    },
    loading: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.bg,
    },
    loadingLabel: {
      marginTop: 14,
      ...type.overline,
      color: colors.muted,
    },
  }),
);
