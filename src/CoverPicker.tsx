import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { COVERS, type Cover } from "@/shared/types";

import { sceneOf } from "./format";
import { Scene } from "./Scene";
import { C } from "./theme";
import { Label, T } from "./ui";

const NAMES: Record<Cover, string> = {
  corniche: "Corniche",
  marina: "Port, le soir",
  parc: "Parc",
  piste: "Piste",
  foret: "Forêt",
  collines: "Collines",
};

/** The picture at the top of a run. « Automatique » follows the place and time. */
export function CoverPicker({ value, place, time, onChange }: { value: Cover | null; place: string; time: number; onChange: (c: Cover | null) => void }) {
  return (
    <View style={{ marginTop: 20 }} role="radiogroup" aria-label="Couverture">
      <View style={{ paddingHorizontal: 18 }}>
        <Label>Couverture</Label>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 18, gap: 10, paddingBottom: 6 }}>
        {[null, ...COVERS].map((c) => {
          const on = value === c;
          const name = c ? NAMES[c] : "Automatique";
          return (
            <Pressable key={name} role="radio" aria-checked={on} aria-label={name} onPress={() => onChange(c)} style={{ width: 152 }}>
              <View style={[s.frame, on && { borderColor: C.pink }]}>
                <Scene kind={c ?? sceneOf({ place, time, cover: null })} height={56} drawn={158} runners={2} />
              </View>
              <T v={on ? "bold" : "small"} style={{ marginTop: 6, textAlign: "center", fontSize: 15 }}>
                {name}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  frame: { borderRadius: 18, borderWidth: 4, borderColor: C.white, overflow: "hidden" },
});
