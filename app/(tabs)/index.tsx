import { Link, router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { RunSummary } from "@/shared/types";
import { Days } from "@/src/Days";
import { addDays, bibText, frTime, plural, today, when, whenShort } from "@/src/format";
import { RunCard } from "@/src/RunCard";
import { Scene } from "@/src/Scene";
import { useSession } from "@/src/session";
import { C, F } from "@/src/theme";
import { Button, Empty, Failed, Icon, Loading, Logo, Page, Round, T, TABS } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

export default function Home() {
  const { me } = useSession();
  const inset = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [day, setDay] = useState<string | null>(null);
  const { data, error, reload } = useLoad<RunSummary[]>(me ? `runs?city=${encodeURIComponent(me.city)}` : "runs");

  const runs = data ?? [];
  const next = runs.find((r) => r.mine && !r.cancelled);
  const shown = day ? runs.filter((r) => r.date === day) : runs;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today(), i));
  const tall = Math.round(Math.min(520, Math.max(next || !me ? 510 : 430, height * 0.62)));

  return (
    <Page title={me ? "Sorties" : "grpd"} bottom={me ? TABS : 40}>
      <View style={[s.hero, { height: tall }]}>
        <Scene kind="corniche" height={tall} runners={4} arrive lift={next || !me ? 84 : 0} />
        <View style={[StyleSheet.absoluteFill, { paddingTop: Math.max(16, inset.top) }]}>
          <View style={s.top}>
            <Logo />
            {me ? <Round label="Mon profil" text={me.name[0].toUpperCase()} onPress={() => router.navigate("/profil")} /> : null}
          </View>
          <T v="hero" style={{ color: C.white, paddingHorizontal: 18, paddingTop: 20, maxWidth: 390 }}>
            {!me ? "Cours avec du monde." : next ? `${whenShort(next.date)}, tu cours.` : "On court quand\u00a0?"}
          </T>
          {!me ? (
            <View style={s.next}>
              <Button look="sun" label="Créer mon compte" onPress={() => router.push("/inscription")} />
            </View>
          ) : next ? (
            <View style={s.next}>
              <Link href={`/s/${next.id}`} asChild>
                <Pressable style={s.strip}>
                  <View style={s.num}>
                    <T style={{ fontFamily: F.bib, fontSize: 32, lineHeight: 36 }}>{bibText(next.mine!.bib)}</T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T v="heavy">
                      {next.place}, {frTime(next.time)}
                    </T>
                    <T v="small">
                      {next.total > 1 ? `Avec ${plural(next.total - 1, "coureur")}, groupe ${next.mine!.group}` : `Groupe ${next.mine!.group}`}
                    </T>
                  </View>
                  <Icon name="go" />
                </Pressable>
              </Link>
            </View>
          ) : null}
        </View>
      </View>
      {!me ? (
        <View style={{ paddingHorizontal: 18, paddingTop: 24 }}>
          <Button look="plain" label="J’ai déjà un compte" onPress={() => router.push("/connexion")} />
        </View>
      ) : null}

      <T v="h2" style={{ paddingHorizontal: 18, paddingTop: 28, paddingBottom: 12 }}>
        {me ? `Sorties à ${me.city}` : "Les prochaines sorties"}
      </T>
      <Days days={days} value={day} onChange={setDay} all={runs.length} />
      <View style={{ paddingHorizontal: 18, paddingTop: 16, gap: 18 }}>
        {error && !data ? (
          <Failed error={error} retry={reload} />
        ) : !data ? (
          <Loading />
        ) : shown.length ? (
          shown.map((r) => <RunCard key={r.id} run={r} me={me?.name} />)
        ) : (
          <Empty
            kind="parc"
            title={day ? `Personne ne court ${when(day).toLowerCase()}` : "Aucune sortie prévue"}
            text="Propose une sortie, les autres suivront."
            action={<Button label="Créer une sortie" onPress={() => router.push(me ? "/creer" : "/inscription?next=/creer")} />}
          />
        )}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  hero: {
    backgroundColor: C.pink,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    overflow: "hidden",
    boxShadow: `0 7px 0 ${C.pinkDark}`,
  },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 18, minHeight: 46 },
  next: { position: "absolute", left: 14, right: 14, bottom: 18 },
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.white,
    borderRadius: 22,
    padding: 10,
    boxShadow: "0 5px 0 rgba(6,43,58,.3)",
  },
  num: { width: 62, height: 54, borderRadius: 9, borderWidth: 2.5, borderColor: C.ink, alignItems: "center", justifyContent: "center" },
});
