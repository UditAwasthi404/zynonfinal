import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { api } from "@/lib/api";
import { radius, space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Empty, Loading } from "@/components/ui";

type Insights = Awaited<ReturnType<typeof api.getInsights>>;

export default function InsightsScreen() {
  const styles = useStyles();
  const [data, setData] = useState<Insights | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    void api
      .getInsights(30)
      .then(setData)
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Insights", headerShown: true }} />
      {loading ? (
        <Loading />
      ) : error || !data ? (
        <Empty title="Insights unavailable" subtitle="Try again later." />
      ) : (
        <View style={styles.grid}>
          <Text style={styles.sub}>Last {data.days} days</Text>
          <Stat label="Posts" value={data.postsPublished} />
          <Stat label="Reels" value={data.reelsPublished} />
          <Stat label="Likes" value={data.likes} />
          <Stat label="Comments" value={data.comments} />
          <Stat label="Saves" value={data.saves} />
          <Stat label="New followers" value={data.newFollowers} />
          <Stat label="Profile visits" value={data.profileVisitsApprox} />
          <Stat label="Reach (approx)" value={data.reachApprox} />
        </View>
      )}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text style={styles.value}>{value.toLocaleString()}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg },
    grid: {
      padding: space.lg,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    sub: {
      width: "100%",
      fontSize: 13,
      color: colors.muted,
      marginBottom: 4,
      fontWeight: "600",
    },
    card: {
      width: "47%",
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      padding: space.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    value: { fontSize: 24, fontWeight: "800", color: colors.text },
    label: { marginTop: 4, fontSize: 13, color: colors.muted, fontWeight: "500" },
  }),
);
