import type { ReactNode } from "react";
import { ScrollView, Text, View, StyleSheet, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ZynonMark } from "@/components/ui/zynon-mark";
import { colors } from "@/lib/theme";

/** Shared editorial layout for login / signup — same copy slots as web AuthStage. */
export function AuthStage({
  brandLede,
  eyebrow,
  titleTop,
  titleBottom,
  lede,
  metaTop,
  metaBottom,
  children,
  brandEyebrow = "Modern Networking",
  brandTitleTop = "Connect and",
  brandTitleBottom = "Collaborate",
  brandFooter = "Zynon · Feed · Messages · People",
}: {
  brandLede: string;
  eyebrow: string;
  titleTop: string;
  titleBottom: string;
  lede: string;
  metaTop: string;
  metaBottom: string;
  children: ReactNode;
  brandEyebrow?: string;
  brandTitleTop?: string;
  brandTitleBottom?: string;
  brandFooter?: string;
}) {
  const { width } = useWindowDimensions();
  const showBrand = width >= 900;

  return (
    <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
      <View style={[styles.stage, showBrand && styles.stageWide]}>
        {showBrand ? (
          <View style={styles.brand} accessibilityElementsHidden>
            <View>
              <View style={styles.brandMarkWrap}>
                <ZynonMark size={44} light />
              </View>
              <Text style={styles.brandKicker}>{brandEyebrow}</Text>
              <Text style={styles.brandTitle}>
                {brandTitleTop}
                {"\n"}
                {brandTitleBottom}
              </Text>
              <Text style={styles.brandLede}>{brandLede}</Text>
            </View>
            <Text style={styles.brandFooter}>{brandFooter}</Text>
          </View>
        ) : null}

        <ScrollView
          style={styles.panel}
          contentContainerStyle={styles.panelInner}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.kickerRow}>
            <Text style={styles.kicker}>{brandEyebrow}</Text>
          </View>

          <View style={styles.header}>
            <Text style={styles.eyebrow}>{eyebrow}</Text>
            <Text style={styles.title}>
              {titleTop}
              {"\n"}
              <Text style={styles.titleMuted}>{titleBottom}</Text>
            </Text>
            <Text style={styles.lede}>{lede}</Text>
          </View>

          <View style={styles.body}>{children}</View>

          <View style={styles.meta}>
            <View>
              <Text style={styles.metaStrong}>Zynon</Text>
              <Text style={styles.metaMuted}>Feed · Messages · People</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.metaStrong}>{metaTop}</Text>
              <Text style={styles.metaMuted}>{metaBottom}</Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  stage: { flex: 1 },
  stageWide: { flexDirection: "row" },
  brand: {
    flex: 1,
    backgroundColor: colors.brand,
    padding: 40,
    justifyContent: "space-between",
  },
  brandMarkWrap: {
    width: 64,
    height: 64,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.15)",
    backgroundColor: "rgba(255,255,255,0.04)",
    alignItems: "center",
    justifyContent: "center",
  },
  brandKicker: {
    marginTop: 32,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: "rgba(255,255,255,0.7)",
  },
  brandTitle: {
    marginTop: 24,
    fontSize: 40,
    fontWeight: "700",
    lineHeight: 42,
    letterSpacing: -1.2,
    color: "#fff",
  },
  brandLede: {
    marginTop: 20,
    maxWidth: 320,
    fontSize: 15,
    lineHeight: 22,
    color: colors.brandMuted,
  },
  brandFooter: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    color: colors.brandMuted,
    textAlign: "center",
  },
  panel: { flex: 1, backgroundColor: colors.bg },
  panelInner: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 32,
    maxWidth: 420,
    width: "100%",
    alignSelf: "center",
    flexGrow: 1,
  },
  kickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kicker: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.muted,
  },
  header: { marginTop: 40 },
  eyebrow: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.accentText,
  },
  title: {
    marginTop: 10,
    fontSize: 34,
    fontWeight: "700",
    lineHeight: 38,
    letterSpacing: -1,
    color: colors.text,
  },
  titleMuted: { color: colors.muted },
  lede: {
    marginTop: 12,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  body: { marginTop: 32, gap: 20 },
  meta: {
    marginTop: 40,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 16,
  },
  metaStrong: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.4,
    color: colors.text,
  },
  metaMuted: {
    marginTop: 4,
    fontSize: 11,
    color: colors.muted,
  },
});
