import { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api, ApiError } from "@/lib/api";
import { colors, radius, space } from "@/lib/theme";
import { Avatar, Button } from "@/components/ui";

type NoteRow = Awaited<ReturnType<typeof api.notesTray>>[number];

export function NotesTray() {
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      setNotes(await api.notesTray());
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function submit() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.createNote(text.trim());
      setText("");
      setOpen(false);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not post note");
    } finally {
      setBusy(false);
    }
  }

  if (notes.length === 0) {
    return (
      <View style={styles.solo}>
        <Pressable style={styles.soloBtn} onPress={() => setOpen(true)}>
          <Text style={styles.soloPlus}>+</Text>
          <Text style={styles.soloLabel}>Leave a note</Text>
        </Pressable>
        <NoteModal
          open={open}
          onClose={() => setOpen(false)}
          text={text}
          setText={setText}
          busy={busy}
          error={error}
          onSubmit={() => void submit()}
        />
      </View>
    );
  }

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        style={styles.wrap}
      >
        <Pressable style={styles.item} onPress={() => setOpen(true)}>
          <View style={styles.addCircle}>
            <Text style={styles.addPlus}>+</Text>
          </View>
          <Text style={styles.label}>Note</Text>
        </Pressable>
        {notes.map((n) => (
          <View key={n.id} style={styles.item}>
            <View style={styles.bubble}>
              <Text style={styles.noteText} numberOfLines={3}>
                {n.text}
              </Text>
            </View>
            <Avatar
              uri={n.user.avatarUrl}
              name={n.user.username}
              size={36}
            />
            <Text style={styles.label} numberOfLines={1}>
              {n.user.username}
            </Text>
          </View>
        ))}
      </ScrollView>

      <NoteModal
        open={open}
        onClose={() => setOpen(false)}
        text={text}
        setText={setText}
        busy={busy}
        error={error}
        onSubmit={() => void submit()}
      />
    </>
  );
}

function NoteModal({
  open,
  onClose,
  text,
  setText,
  busy,
  error,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  text: string;
  setText: (t: string) => void;
  busy: boolean;
  error: string | null;
  onSubmit: () => void;
}) {
  return (
    <Modal visible={open} transparent animationType="fade">
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.sheetTitle}>New note</Text>
          <Text style={styles.sheetHint}>Friends only · 24 hours</Text>
          <TextInput
            value={text}
            onChangeText={setText}
            maxLength={60}
            placeholder="What’s up?"
            placeholderTextColor={colors.muted}
            style={styles.input}
            autoFocus
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label={busy ? "Posting…" : "Share"}
            onPress={onSubmit}
            disabled={busy || !text.trim()}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: {
    maxHeight: 140,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  row: { gap: 14, paddingHorizontal: space.lg, paddingVertical: 12 },
  item: { width: 72, alignItems: "center", gap: 6 },
  bubble: {
    backgroundColor: colors.soft,
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: "center",
    width: "100%",
  },
  addCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
  addPlus: { fontSize: 22, color: colors.muted, fontWeight: "500" },
  label: { fontSize: 11, fontWeight: "500", color: colors.muted },
  noteText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.text,
    textAlign: "center",
    lineHeight: 14,
  },
  solo: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingHorizontal: space.lg,
    paddingVertical: 10,
  },
  soloBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    alignSelf: "flex-start",
    backgroundColor: colors.soft,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
  },
  soloPlus: { fontSize: 16, color: colors.accent, fontWeight: "700" },
  soloLabel: { fontSize: 13, fontWeight: "600", color: colors.text },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "center",
    padding: space.lg,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.xl,
    gap: 10,
  },
  sheetTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
  sheetHint: { fontSize: 12, color: colors.muted },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: colors.text,
    fontSize: 16,
    backgroundColor: colors.bg,
  },
  error: { color: colors.danger, fontSize: 13 },
});
