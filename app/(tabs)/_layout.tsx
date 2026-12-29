import { router, Tabs } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { IconName } from "@/src/icons";
import { useSession } from "@/src/session";
import { C } from "@/src/theme";
import { Icon, T } from "@/src/ui";

const TABS: { name: string; icon: IconName; label: string }[] = [
  { name: "index", icon: "home", label: "Sorties" },
  { name: "dossards", icon: "bib", label: "Dossards" },
  { name: "club", icon: "club", label: "Club" },
  { name: "profil", icon: "me", label: "Profil" },
];

export default function TabsLayout() {
  const { me } = useSession();
  const inset = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.ground } }}
      tabBar={({ state, navigation }) => {
        if (!me) return null;
        const now = state.routes[state.index].name;
        const tabs = TABS.map((t) => (
          <Pressable
            key={t.name}
            role="tab"
            aria-selected={now === t.name}
            onPress={() => navigation.navigate(t.name)}
            style={[s.tab, now === t.name && { backgroundColor: C.white }]}
          >
            <Icon name={t.icon} color={now === t.name ? C.ink : C.mist} />
            <T v="bold" style={{ fontSize: 12.5, lineHeight: 16, letterSpacing: -0.2, color: now === t.name ? C.ink : C.mist }}>
              {t.label}
            </T>
          </Pressable>
        ));
        tabs.splice(
          2,
          0,
          <Pressable key="new" role="button" aria-label="Créer une sortie" onPress={() => router.push("/creer")} style={s.plus}>
            <Icon name="plus" size={28} width={3} color={C.white} />
          </Pressable>,
        );
        return (
          <View pointerEvents="box-none" style={[s.wrap, { paddingBottom: Math.max(12, inset.bottom) }]}>
            <View role="tablist" aria-label="Navigation" style={s.bar}>
              {tabs}
            </View>
          </View>
        );
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} />
      ))}
    </Tabs>
  );
}

const s = StyleSheet.create({
  wrap: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12 },
  bar: {
    backgroundColor: C.ink,
    borderRadius: 26,
    padding: 7,
    flexDirection: "row",
    alignItems: "center",
    boxShadow: "0 10px 26px rgba(6,43,58,.35)",
  },
  tab: { flex: 1, minHeight: 52, borderRadius: 19, alignItems: "center", justifyContent: "center", gap: 3 },
  plus: {
    width: 60,
    height: 60,
    marginTop: -26,
    marginHorizontal: 4,
    borderRadius: 22,
    backgroundColor: C.pink,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: `0 5px 0 ${C.pinkDark}`,
  },
});
