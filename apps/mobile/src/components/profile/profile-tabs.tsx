import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "@/lib/theme";
import { PressableScale } from "@/components/ui/pressable-scale";

export type ProfileTab = "posts" | "reels" | "tagged" | "saved";

const TABS: {
  id: ProfileTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
  ownOnly?: boolean;
}[] = [
  { id: "posts", label: "Posts", icon: "grid-outline", iconActive: "grid" },
  { id: "reels", label: "Reels", icon: "film-outline", iconActive: "film" },
  { id: "tagged", label: "Tagged", icon: "person-outline", iconActive: "person" },
  {
    id: "saved",
    label: "Saved",
    icon: "bookmark-outline",
    iconActive: "bookmark",
    ownOnly: true,
  },
];

export function ProfileTabs({
  value,
  onChange,
  isOwnProfile,
}: {
  value: ProfileTab;
  onChange: (tab: ProfileTab) => void;
  isOwnProfile: boolean;
}) {
  const visible = TABS.filter((t) => !t.ownOnly || isOwnProfile);

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {visible.map((tab) => {
          const active = tab.id === value;
          return (
            <PressableScale
              key={tab.id}
              haptic="select"
              style={[styles.tab, active && styles.tabActive]}
              onPress={() => onChange(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Ionicons
                name={active ? tab.iconActive : tab.icon}
                size={20}
                color={active ? colors.text : colors.muted}
              />
              <Text style={[styles.label, active && styles.labelActive]}>{tab.label}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  row: { flexDirection: "row" },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: colors.text },
  label: { fontSize: 11, fontWeight: "600", color: colors.muted },
  labelActive: { color: colors.text },
});
