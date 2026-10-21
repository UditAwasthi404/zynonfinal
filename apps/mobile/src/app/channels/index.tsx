import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Stack } from "expo-router";
import { api } from "@/lib/api";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Button, Empty, Field, Loading } from "@/components/ui";
import { toast } from "@/lib/toast";

type Channel = {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
};

export default function ChannelsScreen() {
  const styles = useStyles();
  const [items, setItems] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{ id: string; text: string; createdAt: string }>
  >([]);
  const [reply, setReply] = useState("");

  const load = useCallback(async () => {
    try {
      const list = await api.listChannels();
      setItems(list as Channel[]);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function openChannel(id: string) {
    setActiveId(id);
    try {
      const msgs = await api.channelMessages(id);
      setMessages(msgs);
    } catch {
      setMessages([]);
    }
  }

  if (loading) return <Loading />;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Channels", headerShown: true }} />
      <View style={styles.createRow}>
        <Field
          value={name}
          onChangeText={setName}
          placeholder="New channel name"
          style={{ flex: 1 }}
        />
        <Button
          label="Create"
          size="sm"
          onPress={() => {
            const n = name.trim();
            if (!n) return;
            void api
              .createChannel({ name: n })
              .then(() => {
                setName("");
                return load();
              })
              .catch(() => toast.error("Couldn’t create the channel."));
          }}
        />
      </View>
      <FlatList
        data={items}
        keyExtractor={(c) => c.id}
        ListEmptyComponent={
          <Empty title="No channels" subtitle="Create one to broadcast." />
        }
        renderItem={({ item }) => (
          <Pressable
            style={[
              styles.row,
              activeId === item.id && styles.rowActive,
            ]}
            onPress={() => void openChannel(item.id)}
          >
            <Text style={styles.title}>{item.name}</Text>
            {item.description ? (
              <Text style={styles.sub}>{item.description}</Text>
            ) : null}
          </Pressable>
        )}
      />
      {activeId ? (
        <View style={styles.thread}>
          <FlatList
            data={messages}
            keyExtractor={(m) => m.id}
            style={{ maxHeight: 180 }}
            renderItem={({ item }) => (
              <Text style={styles.msg}>{item.text}</Text>
            )}
          />
          <View style={styles.createRow}>
            <Field
              value={reply}
              onChangeText={setReply}
              placeholder="Reply…"
              style={{ flex: 1 }}
            />
            <Button
              label="Send"
              size="sm"
              onPress={() => {
                const t = reply.trim();
                if (!t || !activeId) return;
                void api
                  .channelReply(activeId, t)
                  .then(() => {
                    setReply("");
                    return openChannel(activeId);
                  })
                  .catch(() => toast.error("Couldn’t send. Try again."));
              }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg, padding: space.md },
    createRow: { flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 12 },
    row: {
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.soft,
    },
    rowActive: { backgroundColor: colors.surface },
    title: { color: colors.text, fontWeight: "700", fontSize: 16 },
    sub: { color: colors.muted, marginTop: 2 },
    thread: { marginTop: 12, borderTopWidth: 1, borderTopColor: colors.soft, paddingTop: 12 },
    msg: { color: colors.text, paddingVertical: 4 },
  }),
);
