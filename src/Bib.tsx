import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import type { Group } from "@/shared/types";

import { C, F, PACE } from "./theme";
import { T } from "./ui";

/** The race bib: what you get when you join a run, and your profile card. */
export function Bib({ group, top, main, left, right, size = 150 }: { group: Group; top: string; main: string; left: string; right: string; size?: number }) {
  const [width, setWidth] = useState(340);
  // Archivo at this width takes about .47em per character.
  const px = Math.min(size, (width - 32) / (Math.max(main.length, 2) * 0.5));
  return (
    <View style={s.bib} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={[s.top, { backgroundColor: PACE[group].color }]}>
        <T v="heavy" style={{ fontSize: 16, textAlign: "center" }} numberOfLines={2}>
          {top}
        </T>
      </View>
      <View style={{ height: size * 1.02, justifyContent: "center" }}>
        <Text
          numberOfLines={1}
          style={{ fontFamily: F.bib, fontSize: px, lineHeight: px, color: C.ink, textAlign: "center", letterSpacing: -px * 0.015 }}
        >
          {main}
        </Text>
      </View>
      <View style={s.foot}>
        <T v="heavy" style={s.footText} numberOfLines={1}>
          {left}
        </T>
        <T v="heavy" style={[s.footText, { flexShrink: 0 }]}>
          {right}
        </T>
      </View>
      {[
        { left: 8, top: 8 },
        { right: 8, top: 8 },
        { left: 8, bottom: 50 },
        { right: 8, bottom: 50 },
      ].map((at, i) => (
        <View key={i} aria-hidden style={[s.pin, at]} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  bib: { backgroundColor: C.white, borderRadius: 10, overflow: "hidden", boxShadow: "0 12px 28px rgba(6,43,58,.24)" },
  top: { paddingVertical: 11, paddingHorizontal: 34, minHeight: 43, justifyContent: "center" },
  foot: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    borderTopWidth: 3,
    borderTopColor: C.ink,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  footText: { fontSize: 15, flexShrink: 1 },
  pin: {
    position: "absolute",
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: "#c3d0d5",
    borderWidth: 2,
    borderColor: "#5b7680",
  },
});
