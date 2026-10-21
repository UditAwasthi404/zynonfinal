import { useCallback, useEffect, useState } from "react";
import {
  FlatList,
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

type Product = {
  id: string;
  title: string;
  priceCents: number;
  currency: string;
  url: string | null;
};

export default function ShopScreen() {
  const styles = useStyles();
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api.listShop();
      setItems(r.items);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <Loading />;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Shop", headerShown: true }} />
      <Text style={styles.hint}>
        Commerce shell — list products on your profile. Checkout stays optional
        until Wave 16 payments land.
      </Text>
      <View style={styles.row}>
        <Field
          value={title}
          onChangeText={setTitle}
          placeholder="Product title"
          style={{ flex: 1 }}
        />
        <Field
          value={price}
          onChangeText={setPrice}
          placeholder="Price $"
          keyboardType="decimal-pad"
          style={{ width: 90 }}
        />
        <Button
          label="Add"
          size="sm"
          onPress={() => {
            const t = title.trim();
            const cents = Math.round(Number(price) * 100);
            if (!t || !Number.isFinite(cents) || cents < 0) return;
            void api
              .createShopProduct({ title: t, priceCents: cents })
              .then(() => {
                setTitle("");
                setPrice("");
                return load();
              })
              .catch(() => toast.error("Couldn’t add the product."));
          }}
        />
      </View>
      <FlatList
        data={items}
        keyExtractor={(p) => p.id}
        ListEmptyComponent={
          <Empty title="No products" subtitle="Add your first listing." />
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.price}>
              {(item.priceCents / 100).toFixed(2)} {item.currency}
            </Text>
          </View>
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg, padding: space.md },
    hint: { color: colors.muted, marginBottom: 12, lineHeight: 20 },
    row: { flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 16 },
    card: {
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.soft,
    },
    title: { color: colors.text, fontWeight: "600" },
    price: { color: colors.muted, marginTop: 2 },
  }),
);
