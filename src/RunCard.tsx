import { Link } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import type { RunSummary } from "@/shared/types";

import { frTime, plural, runKm, sceneOf, when } from "./format";
import { Scene } from "./Scene";
import { C, F } from "./theme";
import { Avatar, GroupTag, T } from "./ui";

export function RunCard({ run: r, me }: { run: RunSummary; me?: string }) {
  const people = [...(r.mine && me ? [me] : []), ...r.names].slice(0, 3);
  return (
    <Link href={`/s/${r.id}`} asChild>
      <Pressable style={s.card}>
        <Scene kind={sceneOf(r)} height={158} runners={Math.min(4, Math.max(1, r.total))} />
        <View style={s.time}>
          <T style={{ fontFamily: F.bib, fontSize: 25, lineHeight: 28 }}>{frTime(r.time)}</T>
        </View>
        {r.cancelled || r.mine ? (
          <View style={[s.badge, r.cancelled && { backgroundColor: C.ink }]}>
            <T v="heavy" style={{ fontSize: 14, lineHeight: 18, color: r.cancelled ? C.white : C.ink }}>
              {r.cancelled ? "Annulée" : "Tu y vas"}
            </T>
          </View>
        ) : null}
        <View style={{ padding: 16, paddingTop: 14 }}>
          <T v="h2" level={3}>
            {r.title}
          </T>
          <T v="soft" style={{ marginTop: 4 }}>
            {when(r.date)}, {r.place}, {runKm(r)}{r.kind === "Footing" ? "" : `, ${r.kind.toLowerCase()}`}
          </T>
          {r.club ? <T v="small">{r.clubOnly ? `Réservée au club ${r.club.name}` : `Club ${r.club.name}`}</T> : null}
          <View style={s.foot}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", flexShrink: 1, gap: 5 }} aria-label={`Groupes ${r.groups.map((g) => g.id).join(", ")}`}>
              {r.groups.map((g) => (
                <GroupTag key={g.id} group={g.id} />
              ))}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              {people.map((n, i) => (
                <Avatar key={i} name={n} i={i} size={32} style={{ borderWidth: 2.5, borderColor: C.white, marginLeft: i ? -9 : 0 }} />
              ))}
              <T v="bold" style={{ fontSize: 14, marginLeft: 7 }}>
                {r.total ? plural(r.total, "inscrit") : "Aucun inscrit"}
              </T>
            </View>
          </View>
        </View>
      </Pressable>
    </Link>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.white, borderRadius: 28, overflow: "hidden", boxShadow: `0 5px 0 ${C.line}` },
  time: { position: "absolute", left: 14, top: 14, backgroundColor: C.white, borderRadius: 12, paddingVertical: 4, paddingHorizontal: 11 },
  badge: { position: "absolute", right: 14, top: 14, backgroundColor: C.sun, borderRadius: 99, paddingVertical: 6, paddingHorizontal: 12 },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12 },
});
