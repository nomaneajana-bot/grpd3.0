import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GROUPS, type Group, type RunDetail } from "@/shared/types";
import { post } from "@/src/api";
import { Bib } from "@/src/Bib";
import { bibText, frTime, kmText, plural, runMessage, sceneOf, shortDate, today, when } from "@/src/format";
import { Scene } from "@/src/Scene";
import { useSession } from "@/src/session";
import { ShareSheet } from "@/src/ShareSheet";
import { C, F, PACE } from "@/src/theme";
import {
  anim,
  Avatar,
  Button,
  Empty,
  ErrorText,
  Failed,
  goBack,
  GroupTag,
  Header,
  LinkButton,
  Loading,
  Notice,
  Page,
  Panel,
  Round,
  Row,
  Section,
  Sheet,
  T,
  useAction,
  useToast,
} from "@/src/ui";
import { useLoad } from "@/src/useLoad";

export default function RunPage() {
  const { id, g, partager } = useLocalSearchParams<{ id: string; g?: string; partager?: string }>();
  const { me, emails } = useSession();
  const inset = useSafeAreaInsets();
  const toast = useToast();
  const { data: r, error, reload, setData } = useLoad<RunDetail>(`runs/${encodeURIComponent(id)}`);
  const [picked, setPicked] = useState<Group | null>(GROUPS.find((x) => x === g) ?? null);
  const [sheet, setSheet] = useState<"share" | "cancel" | "leave" | null>(partager ? "share" : null);
  const [bib, setBib] = useState<"new" | "see" | null>(null);
  const act = useAction();

  if (!r) {
    return (
      <Page title="Sortie">
        <Header title={error ? "Sortie" : ""} onClose={() => goBack()} />
        <View style={{ padding: 18 }}>
          {!error ? (
            <Loading />
          ) : error.code === "CLUB_ONLY" ? (
            <Empty
              kind="marina"
              title="Sortie réservée au club"
              text={error.message}
              action={
                me ? (
                  <Button label="Voir les sorties ouvertes" onPress={() => router.replace("/")} />
                ) : (
                  <Button label="Me connecter" onPress={() => router.push(`/connexion?next=/s/${id}`)} />
                )
              }
            />
          ) : (
            <Failed error={error} retry={reload} />
          )}
        </View>
      </Page>
    );
  }

  const open = !r.cancelled && !r.past;
  const usual = me?.group ?? "C";
  const nearest = [...r.groups].sort(
    (a, b) => Math.abs(GROUPS.indexOf(a) - GROUPS.indexOf(usual)) - Math.abs(GROUPS.indexOf(b) - GROUPS.indexOf(usual)),
  )[0];
  const choice = r.mine?.group ?? (picked && r.groups.includes(picked) ? picked : nearest);

  const join = (group: Group) =>
    act.run(async () => {
      const had = r.mine;
      setData(await post<RunDetail>(`runs/${r.id}/join`, { group }));
      if (had) toast(`Tu passes dans le groupe ${group}`);
      else setBib("new");
    });
  const pick = (group: Group) => {
    if (!open) return;
    if (!r.mine) setPicked(group);
    else if (group !== r.mine.group) void join(group);
  };
  const leave = () =>
    act.run(async () => {
      setData(await post<RunDetail>(`runs/${r.id}/leave`));
      setSheet(null);
      toast("Dossard rendu");
    });
  const cancel = () =>
    act.run(async () => {
      const x = await post<{ run: RunDetail; notified: number; sent: boolean }>(`runs/${r.id}/cancel`);
      setData(x.run);
      setSheet(null);
      toast(x.notified && x.sent ? "Sortie annulée, les inscrits sont prévenus" : "Sortie annulée");
    });

  return (
    <Page
      title={r.title}
      dock={
        !open ? undefined : r.mine ? (
          <Button look="sun" label="Voir mon dossard" onPress={() => setBib("see")} />
        ) : (
          <Button
            label="Prendre mon dossard"
            busy={act.busy}
            onPress={() => (me ? void join(choice) : router.push(`/inscription?next=${encodeURIComponent(`/s/${r.id}?g=${choice}`)}`))}
          />
        )
      }
    >
      <Scene kind={sceneOf(r)} height={270 + inset.top} runners={Math.min(4, Math.max(1, r.total))} arrive />
      <View style={[s.bar, { top: Math.max(16, inset.top) }]}>
        <Round label="Retour" icon="back" onPress={() => goBack()} />
        {open ? <Round label="Partager" icon="share" onPress={() => setSheet("share")} /> : <View />}
      </View>
      <View style={s.body}>
        <T v="h1">{r.title}</T>
        <T v="soft" style={{ marginTop: 8 }}>
          Proposée par {r.host.id === me?.id ? "toi" : r.host.name}
          {r.club ? `, ${r.clubOnly ? "réservée au club" : "club"} ${r.club.name}` : ", ouverte à tous"}
        </T>
        {r.cancelled ? <Notice>Cette sortie est annulée.</Notice> : r.past ? <Notice>Cette sortie est passée.</Notice> : null}

        <View style={s.facts}>
          <Fact big={frTime(r.time)} small={r.date <= today() || when(r.date) === "Demain" ? when(r.date) : shortDate(r.date)} />
          <Fact big={kmText(r.km)} small="Distance" />
          <Fact big={String(r.total)} small={r.total > 1 ? "Inscrits" : "Inscrit"} />
        </View>

        {r.canManage && open ? (
          <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
            <Button small look="plain" label="Modifier" style={{ flex: 1 }} onPress={() => router.push(`/modifier/${r.id}`)} />
            <Button small look="plain" label="Annuler" style={{ flex: 1 }} onPress={() => setSheet("cancel")} />
          </View>
        ) : null}

        <Section title={!open ? "Les groupes" : r.mine ? "Ton groupe" : "Choisis ton allure"}>
          <View role={open ? "radiogroup" : undefined} aria-label="Groupes d’allure" style={{ gap: 11 }}>
            {r.groups.map((k) => {
              const on = open && choice === k;
              const c = PACE[k];
              const inside = (
                <>
                  <View style={[s.letter, { backgroundColor: on ? C.white : c.color }]}>
                    <T v="heavy" style={{ fontSize: 26, lineHeight: 32 }}>
                      {k}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T v="heavy" style={{ fontSize: 18 }}>
                      {c.pace} /km
                    </T>
                    <T v="small" style={on && { color: C.ink }}>
                      {c.label}
                    </T>
                  </View>
                  <T v="small" style={on && { color: C.ink }}>
                    {r.counts[k] ? plural(r.counts[k], "coureur") : "Place libre"}
                  </T>
                </>
              );
              const look = [s.group, on && { backgroundColor: c.color, boxShadow: `0 5px 0 ${C.ink}` }];
              return open ? (
                <Pressable key={k} role="radio" aria-checked={on} disabled={act.busy} onPress={() => pick(k)} style={look}>
                  {inside}
                </Pressable>
              ) : (
                <View key={k} style={look}>
                  {inside}
                </View>
              );
            })}
          </View>
          {sheet ? null : <ErrorText>{act.error}</ErrorText>}
        </Section>

        <Section title="Le rendez-vous">
          <Panel>
            <Row
              first
              link
              icon="pin"
              title={r.meeting}
              note={r.meeting === r.place ? "Ouvrir l’itinéraire" : `${r.place}. Ouvrir l’itinéraire`}
              onPress={() =>
                void Linking.openURL(
                  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([...new Set([r.meeting, r.place, r.city])].join(", "))}`,
                )
              }
            />
          </Panel>
        </Section>

        <Section title={r.past ? "Les inscrits" : "Qui vient"}>
          <Panel>
            {!r.runners ? (
              <View style={{ paddingVertical: 14, gap: 12 }}>
                <T v="soft">
                  {r.total ? `${plural(r.total, "personne")} ${r.total > 1 ? "viennent" : "vient"}. Connecte-toi pour voir qui.` : "Personne pour l’instant. Prends le premier dossard."}
                </T>
                <Button small look="plain" label="J’ai déjà un compte" onPress={() => router.push(`/connexion?next=${encodeURIComponent(`/s/${r.id}?g=${choice}`)}`)} />
              </View>
            ) : r.runners.length ? (
              r.runners.map((p, i) => (
                <Row
                  key={p.id}
                  first={!i}
                  left={<Avatar name={p.name} i={i} />}
                  title={p.id === me?.id ? `${p.name} (toi)` : p.name}
                  note={`Dossard ${bibText(p.bib)}`}
                  right={<GroupTag group={p.group} />}
                />
              ))
            ) : (
              <T v="soft" style={{ paddingVertical: 16 }}>
                Personne pour l’instant. Prends le premier dossard.
              </T>
            )}
          </Panel>
          {r.mine && open ? <LinkButton label="Je ne viens plus" onPress={() => setSheet("leave")} /> : null}
        </Section>
      </View>

      <ShareSheet
        open={sheet === "share"}
        onClose={() => {
          setSheet(null);
          // So that reloading the page doesn't open it again.
          if (partager) router.setParams({ partager: undefined });
        }} title="Partage la sortie" message={runMessage(r)} />
      <Sheet
        open={sheet === "leave"}
        onClose={() => setSheet(null)}
        title="Tu ne viens plus ?"
        text="Ton dossard sera rendu. Si tu changes d’avis avant le départ, tu retrouveras le même numéro."
      >
        <ErrorText>{act.error}</ErrorText>
        <Button label="Rendre mon dossard" busy={act.busy} onPress={leave} />
        <Button look="plain" label="Je viens quand même" onPress={() => setSheet(null)} />
      </Sheet>
      <Sheet
        open={sheet === "cancel"}
        onClose={() => setSheet(null)}
        title="Annuler cette sortie ?"
        text={
          emails
            ? "Les inscrits seront prévenus par email. La page reste visible avec la mention « annulée »."
            : "La page reste visible avec la mention « annulée ». Préviens aussi les inscrits toi-même : l’envoi d’emails n’est pas encore activé."
        }
      >
        <ErrorText>{act.error}</ErrorText>
        <Button label="Annuler la sortie" busy={act.busy} onPress={cancel} />
        <Button look="plain" label="Garder la sortie" onPress={() => setSheet(null)} />
      </Sheet>

      {r.mine && me ? (
        <Modal visible={bib !== null} animationType="none" onRequestClose={() => setBib(null)} aria-label="Ton dossard">
          <ScrollView style={{ backgroundColor: C.pink }} contentContainerStyle={s.win}>
            <View style={{ width: "100%", maxWidth: 350, gap: 26 }}>
              <T v="h1" style={{ color: C.white, textAlign: "center", fontSize: 38, lineHeight: 40 }}>
                {bib === "new" ? "Dossard accroché !" : "Ton dossard"}
              </T>
              <View {...(bib === "new" ? anim("slam") : {})}>
                <Bib size={190} group={r.mine.group} top={r.title} main={bibText(r.mine.bib)} left={me.name} right={`${shortDate(r.date)}, ${frTime(r.time)}`} />
              </View>
              <View style={{ gap: 14 }}>
                <Button
                  look="sun"
                  label="Ramener des amis"
                  onPress={() => {
                    setBib(null);
                    setSheet("share");
                  }}
                />
                <Button look="ghost" label="Voir la sortie" onPress={() => setBib(null)} />
              </View>
            </View>
          </ScrollView>
        </Modal>
      ) : null}
    </Page>
  );
}

const Fact = ({ big, small }: { big: string; small: string }) => (
  <View style={s.fact}>
    <T style={{ fontFamily: F.bib, fontSize: 28, lineHeight: 31 }}>{big}</T>
    <T v="small">{small}</T>
  </View>
);

const s = StyleSheet.create({
  bar: { position: "absolute", left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" },
  body: { backgroundColor: C.ground, marginTop: -30, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 22, paddingHorizontal: 18 },
  facts: { flexDirection: "row", gap: 10, marginTop: 16 },
  fact: { flex: 1, backgroundColor: C.white, borderRadius: 18, paddingVertical: 11, paddingHorizontal: 12, boxShadow: `0 4px 0 ${C.line}` },
  group: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    backgroundColor: C.white,
    borderRadius: 20,
    padding: 9,
    paddingRight: 14,
    boxShadow: `0 4px 0 ${C.line}`,
  },
  letter: { width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  win: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24 },
});
