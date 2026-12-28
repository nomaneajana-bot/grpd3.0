import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { type Answer, type Roll, type RollPerson } from "@/shared/types";
import { post } from "@/src/api";
import { frTime, plural, when } from "@/src/format";
import { useSession } from "@/src/session";
import { C, colorOf } from "@/src/theme";
import { Avatar, Button, Chip, ErrorText, Failed, goBack, GroupTag, Header, Icon, LinkButton, Loading, Page, Panel, Row, Section, T, useAction, useToast } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

const SAID: Record<"yes" | "no", string> = { yes: "Inscrit", no: "Prévenu, ne vient pas" };
const said = (a: Answer) => (a ? SAID[a] : "Sans réponse");

export default function RollPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const toast = useToast();
  const { data: r, error, reload, setData } = useLoad<Roll>(me ? `runs/${encodeURIComponent(id)}/roll` : null);
  const [marks, setMarks] = useState<Set<string> | null>(null);
  const [only, setOnly] = useState<string | null>(null);
  const act = useAction();
  if (!me) return <Redirect href={`/connexion?next=/appel/${id}`} />;
  const back = () => goBack(`/s/${id}`);
  if (!r) {
    return (
      <Page title="L’appel">
        <Header title="L’appel" onClose={back} />
        <View style={{ padding: 18 }}>{error ? <Failed error={error} retry={reload} /> : <Loading />}</View>
      </Page>
    );
  }

  const here = marks ?? new Set(r.people.filter((p) => p.present).map((p) => p.id));
  const count = r.people.filter((p) => here.has(p.id)).length;
  const inGroup = (g: string) => r.people.filter((p) => (g === "none" ? !p.group : p.group === g));
  const groups = [...r.groups.map((g) => g.id), "none"].filter((g) => inGroup(g).length);
  const toggle = (p: RollPerson) => {
    const next = new Set(here);
    if (!next.delete(p.id)) next.add(p.id);
    setMarks(next);
  };
  const absent = r.people.filter((p) => !here.has(p.id));
  const excused = absent.filter((p) => p.answer === "no").length;
  const save = () =>
    act.run(async () => {
      setData(await post<Roll>(`runs/${r.id}/roll`, { present: [...here] }));
      setMarks(null);
      toast("Appel enregistré");
    });

  const title = r.open ? "L’appel" : "Les réponses";
  return (
    <Page title={title} dock={r.open ? <Button label={`Enregistrer, ${count} sur ${r.people.length}`} busy={act.busy} onPress={save} /> : undefined}>
      <Header title={title} onClose={back} />
      <View style={{ paddingHorizontal: 18 }}>
        <T v="soft">
          {r.title}, {when(r.date).toLowerCase()} à {frTime(r.time)}
        </T>
        <View style={{ alignItems: "flex-start", marginLeft: -12 }}>
          <LinkButton label="Voir la séance" onPress={() => router.push(`/s/${r.id}`)} />
        </View>
        {r.open ? (
          <>
            <T v="small" style={{ marginTop: 6 }}>
              {marks ? "Tes changements ne sont pas encore enregistrés." : r.taken ? "L’appel est enregistré. Tu peux encore le corriger." : "Touche le nom de chaque personne présente."}
            </T>
            {groups.length > 1 ? (
              <View role="group" aria-label="Groupes" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
                <Chip label="Tous" on={!only} onPress={() => setOnly(null)} />
                {groups.map((g) => (
                  <Chip key={g} label={g === "none" ? "Sans groupe" : g} color={g === "none" ? undefined : colorOf(g)} on={only === g} onPress={() => setOnly(g)} />
                ))}
              </View>
            ) : null}
            <LinkButton label="Cocher tous les inscrits" onPress={() => setMarks(new Set([...here, ...r.people.filter((p) => p.answer === "yes").map((p) => p.id)]))} />
            <T v="small" style={{ textAlign: "center" }}>
              {plural(count, "présent")}, {plural(excused, "excusé")}, {plural(absent.length - excused, "absent")}
            </T>
            <ErrorText>{act.error}</ErrorText>
            {groups
              .filter((g) => !only || g === only)
              .map((g) => (
                <Section key={g} title={g === "none" ? "Sans groupe" : [g, r.groups.find((x) => x.id === g)?.name].filter(Boolean).join(", ")} style={{ marginTop: 18 }}>
                  <Panel>
                    {inGroup(g).map((p, i) => {
                      const on = here.has(p.id);
                      return (
                        <Pressable key={p.id} role="checkbox" aria-checked={on} aria-label={p.name} onPress={() => toggle(p)} style={[s.row, i > 0 && s.line]}>
                          <Avatar name={p.name} i={i} />
                          <View style={{ flex: 1 }}>
                            <T v="bold">{p.name}</T>
                            <T v="small">{said(p.answer)}</T>
                          </View>
                          <View style={[s.box, on && { backgroundColor: C.pink, borderColor: C.pink }]}>{on ? <Icon name="check" color={C.white} width={3} /> : null}</View>
                        </Pressable>
                      );
                    })}
                  </Panel>
                </Section>
              ))}
          </>
        ) : (
          (["yes", "no", null] as Answer[]).map((a) => {
            const list = r.people.filter((p) => p.answer === a);
            return (
              <Section key={String(a)} title={`${a === "yes" ? "Viennent" : a === "no" ? "Ne viennent pas" : "Sans réponse"}, ${list.length}`}>
                <Panel>
                  {list.length ? (
                    list.map((p, i) => <Row key={p.id} first={!i} left={<Avatar name={p.name} i={i} />} title={p.name} right={p.group ? <GroupTag group={p.group} /> : undefined} />)
                  ) : (
                    <T v="soft" style={{ paddingVertical: 16 }}>
                      Personne.
                    </T>
                  )}
                </Panel>
              </Section>
            );
          })
        )}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10 },
  line: { borderTopWidth: 2, borderTopColor: C.well },
  box: { width: 34, height: 34, borderRadius: 11, borderWidth: 2.5, borderColor: C.line, alignItems: "center", justifyContent: "center" },
});
