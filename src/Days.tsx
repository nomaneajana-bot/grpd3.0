import { Pressable, ScrollView, StyleSheet } from "react-native";

import { dayNumber, shortDate, today, weekday } from "./format";
import { C } from "./theme";
import { T } from "./ui";

/** A strip of days to tap. `all` adds a first tile that shows everything. */
export function Days({ days, value, onChange, all }: { days: string[]; value: string | null; onChange: (d: string | null) => void; all?: number }) {
  const now = today();
  const tile = (key: string, big: string, small: string, on: boolean, label: string, press: () => void) => (
    <Pressable key={key} role="button" aria-pressed={on} aria-label={label} onPress={press} style={[s.day, on && s.on]}>
      <T v="heavy" style={{ fontSize: 23, lineHeight: 27, color: on ? C.white : C.ink }}>
        {big}
      </T>
      <T v="bold" style={{ fontSize: 14, lineHeight: 18, color: on ? C.mist : C.inkSoft }}>
        {small}
      </T>
    </Pressable>
  );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingBottom: 6 }}
    >
      {all !== undefined ? tile("all", String(all), "Toutes", value === null, "Toutes les sorties", () => onChange(null)) : null}
      {days.map((d) => tile(d, dayNumber(d), d === now ? "auj." : weekday(d), value === d, shortDate(d), () => onChange(d)))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  day: { minWidth: 62, minHeight: 66, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.white, alignItems: "center", justifyContent: "center" },
  on: { backgroundColor: C.ink, boxShadow: "0 4px 0 #000d14" },
});
