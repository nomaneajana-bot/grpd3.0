import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import { type ClubDetail, type ClubPerson, type GroupDef } from "@/shared/types";

import { api, post } from "./api";
import { ClubForm } from "./ClubForm";
import { addDays, plural, siteUrl, today, weekMessage } from "./format";
import { RunCard } from "./RunCard";
import { useSession } from "./session";
import { ShareSheet } from "./ShareSheet";
import { C, colorOf } from "./theme";
import { Avatar, Button, Chip, Choice, Empty, ErrorText, Failed, Field, GroupTag, LinkButton, Loading, Logo, Notice, Page, Panel, Round, Row, Section, Sheet, T, TABS, useAction, useToast } from "./ui";
import { useLoad } from "./useLoad";

const ROLE = { admin: "Responsable", coach: "Coach", member: undefined };

/** Lanes of a running track, behind the club's name */
export const Track = () => (
  <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 400 220" preserveAspectRatio="xMaxYMax slice" aria-hidden>
    {[60, 107, 154, 201, 248, 295].map((r) => (
      <Circle key={r} cx={430} cy={250} r={r} fill="none" stroke="#fff" strokeOpacity={0.28} strokeWidth={3} />
    ))}
  </Svg>
);

export function ClubView({ id, onBack, above, below, onLeft }: { id: string; onBack?: () => void; above?: ReactNode; below?: ReactNode; onLeft: () => void }) {
  const { me } = useSession();
  const inset = useSafeAreaInsets();
  const toast = useToast();
  const { data: k, error, reload, setData } = useLoad<ClubDetail>(`clubs/${encodeURIComponent(id)}`);
  const act = useAction();
  const [invite, setInvite] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"invite" | "edit" | "leave" | "week" | "groups" | null>(null);
  const [person, setPerson] = useState<ClubPerson | null>(null);

  const [only, setOnly] = useState<string | null>(null);

  const change = (who: ClubPerson, action: string, done: string) =>
    act.run(async () => {
      setData(await post<ClubDetail>(`clubs/${id}/members/${who.id}`, { action }));
      setPerson(null);
      toast(done);
    });
  const place = (who: ClubPerson, group: string | null, done: string, kind?: string) =>
    act.run(async () => {
      setData(await post<ClubDetail>(`clubs/${id}/groups`, { users: [who.id], group, kind }));
      setPerson(null);
      toast(done);
    });
  const openInvite = (renew = false) =>
    act.run(async () => {
      setInvite((await post<{ code: string }>(`clubs/${id}/invite`, { renew })).code);
      setSheet("invite");
      if (renew) toast("Nouveau lien prêt, l’ancien ne marche plus");
    });

  const inside = k?.status === "approved";
  const boss = inside && k.role !== "member";
  const week = (k?.runs ?? []).filter((r) => r.date < addDays(today(), 7));
  const inGroup = (g: string) => (k?.people ?? []).filter((p) => (g === "none" ? !p.group : p.group === g));
  const shown = only ? inGroup(only) : (k?.people ?? []);
  return (
    <Page title={k?.name ?? "Club"} bottom={onBack ? 40 : TABS}>
      <View style={[s.top, { paddingTop: Math.max(18, inset.top) }]}>
        <Track />
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 46 }}>
          {onBack ? <Round label="Retour" icon="back" onPress={onBack} /> : <Logo />}
          {boss ? <Round label="Modifier le club" icon="edit" onPress={() => setSheet("edit")} /> : null}
        </View>
        <T v="hero" style={{ color: C.white, marginTop: 22 }}>
          {k?.name ?? "Club"}
        </T>
        {k ? (
          <T v="heavy" style={{ color: C.white, marginTop: 6 }}>
            {k.city}, {plural(k.members, "membre")}
          </T>
        ) : null}
      </View>
      {above}
      <View style={{ paddingHorizontal: 18 }}>
        {!k ? (
          <View style={{ marginTop: 24 }}>{error ? <Failed error={error} retry={reload} /> : <Loading />}</View>
        ) : (
          <>
            {boss ? (
              <Section>
                <Button look="sun" icon="link" label="Inviter des coureurs" busy={act.busy && !person && !sheet} onPress={() => void openInvite()} />
                <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
                  <Button small look="plain" icon="plus" label="Séance" style={{ flex: 1 }} onPress={() => router.push(`/creer?club=${id}`)} />
                  <Button small look="plain" icon="check" label="Présences" style={{ flex: 1 }} onPress={() => router.push(`/presences/${id}`)} />
                </View>
                {week.length ? <Button small look="plain" icon="share" label="Envoyer le programme de la semaine" style={{ marginTop: 14 }} onPress={() => setSheet("week")} /> : null}
              </Section>
            ) : k.status === "pending" ? (
              <Notice>Ta demande est envoyée. Un responsable du club doit l’accepter.</Notice>
            ) : !inside ? (
              <Section>
                <Button
                  label="Demander à rejoindre"
                  busy={act.busy}
                  onPress={() =>
                    act.run(async () => {
                      setData(await post<ClubDetail>(`clubs/${id}/request`));
                      toast("Demande envoyée");
                    })
                  }
                />
                <T v="small" style={{ marginTop: 12 }}>
                  Un responsable accepte les nouveaux membres. Si quelqu’un t’a envoyé un lien d’invitation, ouvre-le pour entrer directement.
                </T>
              </Section>
            ) : null}
            {!sheet && !person ? <ErrorText>{act.error}</ErrorText> : null}

            {inside && k.people.some((p) => p.id === me?.id && !p.group) ? (
              <Section title="Ton groupe dans ce club">
                <View role="group" aria-label="Ton groupe" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  {k.groups.map((g) => (
                    <Chip
                      key={g.id}
                      label={[g.name ? `${g.id} ${g.name}` : g.id, g.pace].filter(Boolean).join(", ")}
                      color={colorOf(g.id)}
                      on={false}
                      onPress={() =>
                        void act.run(async () => {
                          setData(await post<ClubDetail>(`clubs/${id}/group`, { group: g.id }));
                          toast(`Tu es dans le groupe ${g.id}`);
                        })
                      }
                    />
                  ))}
                </View>
                <T v="small" style={{ marginTop: 10 }}>
                  Si tu hésites, laisse ton coach choisir. Lui seul pourra ensuite le changer.
                </T>
              </Section>
            ) : null}

            {k.requests.length ? (
              <Section title={plural(k.requests.length, "demande")}>
                <Panel>
                  {k.requests.map((p, i) => (
                    <View key={p.id} style={[{ paddingVertical: 12, gap: 10 }, i > 0 && { borderTopWidth: 2, borderTopColor: C.well }]}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                        <Avatar name={p.name} i={i + 2} />
                        <T v="bold" style={{ flex: 1 }}>
                          {p.name}
                        </T>
                      </View>
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <Button small look="plain" label="Refuser" style={{ flex: 1 }} onPress={() => void change(p, "refuse", "Demande refusée")} />
                        <Button small look="sun" label="Accepter" style={{ flex: 1 }} onPress={() => void change(p, "accept", `${p.name} rejoint le club`)} />
                      </View>
                    </View>
                  ))}
                </Panel>
              </Section>
            ) : null}

            <Section title="Prochaines sorties du club">
              {k.runs.length ? (
                <View style={{ gap: 18 }}>
                  {k.runs.map((r) => (
                    <RunCard key={r.id} run={r} me={me?.name} />
                  ))}
                </View>
              ) : inside ? (
                <Empty
                  kind="parc"
                  title="Aucune sortie prévue"
                  text="Lance la prochaine, seuls les membres la verront."
                  action={<Button label="Créer une sortie" onPress={() => router.push(`/creer?club=${id}`)} />}
                />
              ) : (
                <T v="soft">Les sorties réservées aux membres ne s’affichent pas ici.</T>
              )}
            </Section>

            {inside ? (
              <Section title="Les membres">
                {boss ? (
                  <Button small look="plain" icon="club" label="Placer les coureurs" style={{ marginBottom: 16 }} onPress={() => router.push(`/groupes/${id}`)} />
                ) : null}
                {boss || k.people.some((p) => p.group) ? (
                  <View role="group" aria-label="Groupes" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                    <Chip label={`Tous, ${k.people.length}`} on={!only} onPress={() => setOnly(null)} />
                    {k.groups.map(({ id: g }) => (
                      <Chip key={g} label={`${g}, ${inGroup(g).length}`} color={colorOf(g)} on={only === g} onPress={() => setOnly(g)} />
                    ))}
                    {inGroup("none").length ? <Chip label={`Sans groupe, ${inGroup("none").length}`} on={only === "none"} onPress={() => setOnly("none")} /> : null}
                  </View>
                ) : null}
                <Panel>
                  {!shown.length ? (
                    <T v="soft" style={{ paddingVertical: 16 }}>
                      {only === "none" ? "Tout le monde a un groupe." : "Personne dans ce groupe pour l’instant."}
                    </T>
                  ) : null}
                  {shown.map((p, i) => (
                    <Row
                      key={p.id}
                      first={!i}
                      left={<Avatar name={p.name} i={i} />}
                      title={p.id === me?.id ? `${p.name} (toi)` : p.name}
                      note={ROLE[p.role]}
                      right={p.group ? <GroupTag group={p.group} /> : undefined}
                      link={boss}
                      onPress={boss ? () => setPerson(p) : undefined}
                    />
                  ))}
                </Panel>
                {boss ? <LinkButton label="Changer les groupes" onPress={() => setSheet("groups")} /> : null}
                <LinkButton label="Quitter le club" onPress={() => setSheet("leave")} />
              </Section>
            ) : null}
          </>
        )}
        {below}
      </View>

      {k ? (
        <>
          <ShareSheet
            open={sheet === "invite" && invite !== null}
            onClose={() => setSheet(null)}
            title="Invite tes coureurs"
            message={`Rejoins ${k.name} sur grpd : ${siteUrl()}/c/${invite}`}
            more={<LinkButton label="Changer le lien" onPress={() => void openInvite(true)} />}
          />
          <ShareSheet open={sheet === "week"} onClose={() => setSheet(null)} title="Le programme de la semaine" message={weekMessage(k.name, week)} />
          <Sheet open={sheet === "groups"} onClose={() => setSheet(null)} title="Les groupes" text="Du plus rapide au plus tranquille. Le sigle est ce qui s’affiche partout : M, A, B1. Si tu retires un groupe ou changes son sigle, ses coureurs seront à replacer.">
            <GroupsForm
              start={k.groups}
              onSave={async (groups) => {
                setData(await api<ClubDetail>("PATCH", `clubs/${id}`, { groups }));
                setSheet(null);
                toast("Groupes mis à jour");
              }}
            />
          </Sheet>
          <Sheet open={sheet === "edit"} onClose={() => setSheet(null)} title="Modifier le club">
            <ClubForm
              start={{ name: k.name, city: k.city }}
              label="Enregistrer"
              onSave={async (b) => {
                setData(await api<ClubDetail>("PATCH", `clubs/${id}`, b));
                setSheet(null);
                toast("Club mis à jour");
              }}
            />
          </Sheet>
          <Sheet
            open={sheet === "leave"}
            onClose={() => setSheet(null)}
            title="Quitter le club ?"
            text={
              k.members === 1
                ? "Tu es la seule personne du club. Il sera supprimé, avec ses prochaines sorties."
                : "Tu ne verras plus les sorties réservées aux membres et tes dossards du club seront rendus."
            }
          >
            <ErrorText>{act.error}</ErrorText>
            <Button
              label="Quitter le club"
              busy={act.busy}
              onPress={() =>
                act.run(async () => {
                  await post(`clubs/${id}/leave`);
                  setSheet(null);
                  toast(`Tu as quitté ${k.name}`);
                  onLeft();
                })
              }
            />
            <Button look="plain" label="Rester" onPress={() => setSheet(null)} />
          </Sheet>
          <Sheet open={person !== null} onClose={() => setPerson(null)} title={person?.name ?? ""} text={person ? (ROLE[person.role] ?? "Membre") : ""}>
            <ErrorText>{act.error}</ErrorText>
            {person ? (
              <Choice label="Groupe habituel">
                {k.groups.map(({ id: g, name }) => (
                  <Chip
                    key={g}
                    label={name ? `${g} ${name}` : g}
                    color={colorOf(g)}
                    on={person.group === g}
                    onPress={() => void place(person, g, `${person.name} passe dans le groupe ${g}`)}
                  />
                ))}
                {person.group ? <Chip label="Sans groupe" on={false} onPress={() => void place(person, null, `${person.name} n’a plus de groupe`)} /> : null}
              </Choice>
            ) : null}
            {person && Object.keys(person.byKind).length ? (
              <Choice label="Sauf pour">
                {Object.entries(person.byKind).map(([kind, g]) => (
                  <Chip key={kind} label={`${kind} : ${g}, retirer`} on={false} onPress={() => void place(person, null, `${person.name} reprend son groupe habituel`, kind)} />
                ))}
              </Choice>
            ) : null}
            {person && person.id !== me?.id && k.role === "admin" ? (
              <>
                {person.role === "member" ? (
                  <Button look="sun" label="Nommer coach" onPress={() => void change(person, "coach", `${person.name} est coach`)} />
                ) : (
                  <Button look="plain" label="Redevient simple membre" onPress={() => void change(person, "demote", `${person.name} redevient membre`)} />
                )}
                {person.role !== "admin" ? <Button look="plain" label="Nommer responsable" onPress={() => void change(person, "promote", `${person.name} est responsable`)} /> : null}
              </>
            ) : null}
            {person && person.id !== me?.id && (k.role === "admin" || person.role === "member") ? (
              <Button label="Retirer du club" onPress={() => void change(person, "remove", `${person.name} n’est plus dans le club`)} />
            ) : null}
            <Button look="plain" label="Fermer" onPress={() => setPerson(null)} />
          </Sheet>
        </>
      ) : null}
    </Page>
  );
}

function GroupsForm({ start, onSave }: { start: GroupDef[]; onSave: (l: GroupDef[]) => Promise<void> }) {
  const [list, setList] = useState(start);
  const { busy, error, run } = useAction();
  const set = (i: number, more: Partial<GroupDef>) => setList(list.map((g, x) => (x === i ? { ...g, ...more } : g)));
  return (
    <>
      {list.map((g, i) => (
          <View key={i} role="group" aria-label={`Groupe ${i + 1}`} style={s.groupRow}>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ width: 74 }}>
                <Field label="Sigle" value={g.id} maxLength={3} autoCapitalize="characters" onChangeText={(id) => set(i, { id: id.toUpperCase() })} style={{ textAlign: "center" }} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Nom" value={g.name} maxLength={20} placeholder="Facultatif" onChangeText={(name) => set(i, { name })} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Allure" value={g.pace} maxLength={20} placeholder="5:00 à 5:45" onChangeText={(pace) => set(i, { pace })} />
              </View>
            </View>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              {i ? <LinkButton label="Monter" onPress={() => setList([...list.slice(0, i - 1), g, list[i - 1], ...list.slice(i + 1)])} /> : <View />}
              {list.length > 1 ? <LinkButton label={`Retirer ${g.id}`} onPress={() => setList(list.filter((_, x) => x !== i))} /> : null}
            </View>
          </View>
      ))}
      {list.length < 10 ? <Button look="plain" icon="plus" label="Ajouter un groupe" onPress={() => setList([...list, { id: "", name: "", pace: "" }])} /> : null}
      <Button label="Enregistrer" busy={busy} onPress={() => void run(() => onSave(list))} />
      <ErrorText>{error}</ErrorText>
    </>
  );
}

const s = StyleSheet.create({
  groupRow: { borderBottomWidth: 2, borderBottomColor: C.well, paddingBottom: 6 },
  top: {
    backgroundColor: C.pink,
    paddingHorizontal: 18,
    paddingBottom: 26,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: "hidden",
    boxShadow: `0 7px 0 ${C.pinkDark}`,
  },
});
