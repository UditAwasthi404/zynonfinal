import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  dismissMobileJob,
  getUploadJobs,
  retryMobileJob,
  subscribeUploadQueue,
} from "@/lib/upload-queue";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";

export function UploadBanner() {
  const styles = useStyles();
  const [tick, setTick] = useState(0);

  useEffect(() => subscribeUploadQueue(() => setTick((n) => n + 1)), []);

  const jobs = getUploadJobs().filter((j) => j.status !== "done");
  void tick;
  if (!jobs.length) return null;

  return (
    <View style={styles.wrap}>
      {jobs.map((job) => (
        <View key={job.id} style={styles.row}>
          <View style={styles.dot} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>
              {job.status === "uploading"
                ? job.isReel
                  ? "Uploading Reel…"
                  : "Uploading post…"
                : job.status === "queued"
                  ? "Waiting to upload…"
                  : "Upload failed"}
            </Text>
            {job.error ? (
              <Text style={styles.error} numberOfLines={2}>
                {job.error}
              </Text>
            ) : null}
          </View>
          {job.status === "error" ? (
            <Pressable
              onPress={() => retryMobileJob(job.id)}
              hitSlop={8}
              style={styles.action}
            >
              <Text style={styles.actionText}>Retry</Text>
            </Pressable>
          ) : null}
          {job.status === "error" ? (
            <Pressable
              onPress={() => dismissMobileJob(job.id)}
              hitSlop={8}
              style={styles.action}
            >
              <Text style={styles.dismiss}>Dismiss</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    wrap: {
      backgroundColor: colors.accentSoft,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: space.lg,
      paddingVertical: 11,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.accent,
    },
    title: { fontSize: 13, fontWeight: "600", color: colors.text },
    error: { marginTop: 2, fontSize: 12, color: colors.danger },
    action: { paddingHorizontal: 6, paddingVertical: 4 },
    actionText: { fontSize: 13, fontWeight: "700", color: colors.accent },
    dismiss: { fontSize: 13, color: colors.muted },
  }),
);
