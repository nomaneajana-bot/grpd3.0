import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";

import type { ClubDetail, ClubPerson } from "@/shared/types";

import { api, post } from "./api";
import { ClubForm } from "./ClubForm";
import { plural, siteUrl } from "./format";
import { RunCard } from "./RunCard";
import { useSession } from "./session";
import { ShareSheet } from "./ShareSheet";
import { C } from "./theme";
import { Avatar, Button, Empty, ErrorText, Failed, LinkButton, Loading, Logo, Notice, Page, Panel, Round, Row, Section, Sheet, T, TABS, useAction, useToast } from "./ui";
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
  const [sheet, setSheet] = useState<"invite" | "edit" | "leave" | null>(null);
  const [person, setPerson] = useState<ClubPerson | null>(null);

  const change = (who: ClubPerson, action: string, done: string) =>
    act.run(async () => {
      setData(await post<ClubDetail>(`clubs/${id}/members/${who.id}`, { action }));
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
                <Panel>
                  {k.people.map((p, i) => (
                    <Row
                      key={p.id}
                      first={!i}
                      left={<Avatar name={p.name} i={i} />}
                      title={p.id === me?.id ? `${p.name} (toi)` : p.name}
                      note={ROLE[p.role]}
                      link={boss && p.id !== me?.id}
                      onPress={boss && p.id !== me?.id ? () => setPerson(p) : undefined}
                    />
                  ))}
                </Panel>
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
            {person && k.role === "admin" ? (
              person.role === "admin" ? (
                <Button look="plain" label="Retirer le rôle de responsable" onPress={() => void change(person, "demote", `${person.name} redevient membre`)} />
              ) : (
                <Button look="sun" label="Nommer responsable" onPress={() => void change(person, "promote", `${person.name} est responsable`)} />
              )
            ) : null}
            {person && (k.role === "admin" || person.role === "member") ? (
              <Button label="Retirer du club" onPress={() => void change(person, "remove", `${person.name} n’est plus dans le club`)} />
            ) : null}
            <Button look="plain" label="Fermer" onPress={() => setPerson(null)} />
          </Sheet>
        </>
      ) : null}
    </Page>
  );
}

const s = StyleSheet.create({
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
