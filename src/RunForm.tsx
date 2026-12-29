import { useRef, useState } from "react";
import { Pressable, StyleSheet, type TextInput, View } from "react-native";

import { CITIES, type ClubSummary, GROUP_DEFS, KINDS, type Me, type RunInput } from "@/shared/types";

import { CoverPicker } from "./CoverPicker";
import { Days } from "./Days";
import { addDays, kmText, today } from "./format";
import { C, colorOf, F } from "./theme";
import { TimeInput } from "./TimeInput";
import { Button, Chip, Choice, ErrorText, Field, Header, Icon, Label, LinkButton, Page, T, useAction } from "./ui";

const PLACES: Partial<Record<string, string[]>> = {
  Casablanca: ["La Corniche", "Marina", "Parc de la Ligue arabe", "Vélodrome"],
};

export const blankRun = (me: Me, club?: ClubSummary): RunInput => ({
  title: "",
  place: "",
  meeting: "",
  city: me.city,
  date: addDays(today(), 1),
  time: 7 * 60,
  km: 8,
  kind: "Footing",
  cover: null,
  program: {},
  groups: (club?.groups ?? GROUP_DEFS).map((g) => g.id),
  clubId: club?.id ?? null,
});

/** A part of the program while it is being typed */
type Draft = { groups: string[]; km: string; text: string };
const toKm = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : undefined);

export function RunForm({ start, clubs, editing, onSave, onClose }: { start: RunInput; clubs: ClubSummary[]; editing: boolean; onSave: (r: RunInput) => Promise<void>; onClose: () => void }) {
  const [f, setF] = useState(start);
  const [time, setTime] = useState<number | null>(start.time);
  const [missing, setMissing] = useState<{ title?: string; place?: string; time?: string; parts?: string }>({});
  const title = useRef<TextInput>(null);
  const place = useRef<TextInput>(null);
  const { busy, error, run } = useAction();
  const set = (more: Partial<RunInput>) => setF((x) => ({ ...x, ...more }));

  const month = Array.from({ length: 30 }, (_, i) => addDays(today(), i));
  const days = month.includes(start.date) ? month : [...month, start.date].sort();
  const [writing, setWriting] = useState(false);
  const [parts, setParts] = useState<Draft[]>(
    (start.program.parts ?? []).map((p) => ({ groups: p.groups, km: p.km ? String(p.km).replace(".", ",") : "", text: p.text })),
  );
  const mine = clubs.filter((c) => c.status === "approved");

  const club = mine.find((c) => c.id === f.clubId);
  const coach = club !== undefined && club.role !== "member";
  const program = writing || coach || Object.keys(start.program).length > 0;
  const defs = [
    ...(club?.groups ?? GROUP_DEFS),
    // A group the club has removed since stays on the runs that had it.
    ...(f.clubId === start.clubId ? start.groups : [])
      .filter((id) => !(club?.groups ?? GROUP_DEFS).some((g) => g.id === id))
      .map((id) => ({ id, name: "", pace: "" })),
  ];
  const write = (k: "all" | "notes", text: string) => set({ program: { ...f.program, [k]: text } });
  const setPart = (i: number, more: Partial<Draft>) => setParts((l) => l.map((p, x) => (x === i ? { ...p, ...more } : p)));
  const placed = new Set(parts.flatMap((p) => p.groups));
  const measured = parts.flatMap((p) => toKm(p.km) || []);
  const pickClub = (c: ClubSummary | null) => {
    if ((c?.id ?? null) === f.clubId) return;
    const groups = (c?.groups ?? GROUP_DEFS).map((g) => g.id);
    set({ clubId: c?.id ?? null, groups });
    setParts((l) => l.map((p) => ({ ...p, groups: p.groups.filter((g) => groups.includes(g)) })));
  };

  const save = () => {
    const m: typeof missing = {};
    const used = parts.filter((p) => p.text.trim() || p.km.trim());
    if (used.some((p) => !p.groups.length)) m.parts = "Choisis les groupes de chaque programme.";
    else if (used.some((p) => Number.isNaN(toKm(p.km)))) m.parts = "Écris la distance en chiffres, par exemple 12.";
    if (!f.title.trim()) m.title = "Donne un nom à ta sortie pour que les autres la reconnaissent.";
    if (!f.place.trim()) m.place = "Dis où vous courez.";
    if (time === null) m.time = "Choisis une heure de départ.";
    setMissing(m);
    if (m.title) return title.current?.focus();
    if (m.place) return place.current?.focus();
    if (time === null || m.parts) return;
    void run(() =>
      onSave({
        ...f,
        time,
        // With a distance per group, the run's own is the longest of them.
        km: measured.length ? Math.max(...measured) : f.km,
        program: { all: f.program.all, notes: f.program.notes, parts: used.map((p) => ({ groups: p.groups, km: toKm(p.km), text: p.text })) },
      }),
    );
  };

  return (
    <Page title={editing ? "Modifier la sortie" : "Nouvelle sortie"}>
      <Header title={editing ? "Modifier la sortie" : "Nouvelle sortie"} icon="close" onClose={onClose} />
      <View style={{ paddingHorizontal: 18 }}>
        <Field
          ref={title}
          label="Nom de la sortie"
          value={f.title}
          maxLength={60}
          placeholder="Footing du dimanche"
          error={missing.title}
          onChangeText={(t) => {
            set({ title: t });
            setMissing((x) => ({ ...x, title: undefined }));
          }}
        />
        <Field
          ref={place}
          label="Lieu"
          value={f.place}
          maxLength={60}
          placeholder="Le parc, la plage, le stade"
          error={missing.place}
          onChangeText={(t) => {
            set({ place: t });
            setMissing((x) => ({ ...x, place: undefined }));
          }}
        />
        {PLACES[f.city] ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            {PLACES[f.city]!.map((p) => (
              <Chip
                key={p}
                label={p}
                on={f.place === p}
                onPress={() => {
                  set({ place: p });
                  setMissing((x) => ({ ...x, place: undefined }));
                }}
              />
            ))}
          </View>
        ) : null}
        <Field label="Point de rendez-vous" value={f.meeting} maxLength={120} placeholder="Devant l’entrée principale" onChangeText={(t) => set({ meeting: t })} />

        <Choice label="Ville">
          {CITIES.map((c) => (
            <Chip key={c} label={c} on={f.city === c} onPress={() => set({ city: c })} />
          ))}
        </Choice>
      </View>

      <View style={{ marginTop: 20 }} role="group" aria-label="Jour">
        <View style={{ paddingHorizontal: 18 }}>
          <Label>Jour</Label>
        </View>
        <Days days={days} value={f.date} onChange={(d) => d && set({ date: d })} />
      </View>

      <View style={{ paddingHorizontal: 18 }}>
        <View style={{ flexDirection: "row", gap: 14 }}>
          <View style={{ flex: 1 }}>
            <TimeInput value={start.time} onChange={setTime} />
            <ErrorText>{missing.time}</ErrorText>
          </View>
          <View style={[{ flex: 1.25, marginTop: 20 }, measured.length > 0 && { display: "none" }]}>
            <Label>Distance</Label>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Pressable role="button" aria-label="Moins loin" onPress={() => set({ km: Math.max(1, Math.ceil(f.km) - 1) })} style={s.step}>
                <Icon name="minus" />
              </Pressable>
              <T aria-live="polite" style={{ flex: 1, textAlign: "center", fontFamily: F.bib, fontSize: 26, lineHeight: 30 }}>
                {kmText(f.km)}
              </T>
              <Pressable role="button" aria-label="Plus loin" onPress={() => set({ km: Math.min(100, Math.floor(f.km) + 1) })} style={s.step}>
                <Icon name="plus" />
              </Pressable>
            </View>
          </View>
        </View>

        <Choice label="Type de séance">
          {KINDS.map((k) => (
            <Chip key={k} label={k} on={f.kind === k} onPress={() => set({ kind: k })} />
          ))}
        </Choice>

        {mine.length ? (
          <Choice label="Qui peut venir">
            <Chip label="Tout le monde" on={!f.clubId} onPress={() => pickClub(null)} />
            {mine.map((c) => (
              <Chip key={c.id} label={`Club ${c.name}`} on={f.clubId === c.id} onPress={() => pickClub(c)} />
            ))}
          </Choice>
        ) : null}

        <Choice label="Groupes d’allure">
          {defs.map(({ id: g, name, pace }) => {
            const on = f.groups.includes(g);
            return (
              <Chip
                key={g}
                label={[g, pace || name].filter(Boolean).join(", ")}
                on={on}
                color={colorOf(g)}
                onPress={() => {
                  // At least one group stays on.
                  if (on && f.groups.length === 1) return;
                  set({ groups: defs.map((x) => x.id).filter((x) => (x === g ? !on : f.groups.includes(x))) });
                  if (on) setParts((l) => l.map((p) => ({ ...p, groups: p.groups.filter((x) => x !== g) })));
                }}
              />
            );
          })}
        </Choice>
        {coach ? (
          <T v="small" style={{ marginTop: 10 }}>
            Chaque coureur est déjà dans son groupe. Pour en déplacer, ouvre la séance une fois publiée.
          </T>
        ) : null}

        {program ? (
          <>
            <Field
              label="Pour tous"
              value={f.program.all ?? ""}
              multiline
              maxLength={3000}
              placeholder="Échauffement, retour au calme"
              hint="Facultatif. Entoure un mot d’*étoiles* pour le mettre en gras."
              onChangeText={(t) => write("all", t)}
              style={s.long}
            />
            {parts.map((p, i) => (
              <View key={i} style={s.part} role="group" aria-label={`Programme ${i + 1}`}>
                <Choice label="Pour les groupes">
                  {f.groups.map((g) => {
                    const on = p.groups.includes(g);
                    return (
                      <Chip
                        key={g}
                        label={g}
                        color={colorOf(g)}
                        on={on}
                        // A group has one program: picking it here takes it out of the others.
                        onPress={() => {
                          setParts((l) =>
                            l.map((x, n) => ({ ...x, groups: f.groups.filter((id) => (id === g ? n === i && !on : x.groups.includes(id))) })),
                          );
                          setMissing((x) => ({ ...x, parts: undefined }));
                        }}
                      />
                    );
                  })}
                </Choice>
                <Field label="Distance en km" value={p.km} maxLength={5} inputMode="decimal" placeholder="12" onChangeText={(t) => setPart(i, { km: t })} />
                <Field
                  label="Ce qu’il faut courir"
                  value={p.text}
                  multiline
                  maxLength={3000}
                  placeholder="Footing de récupération, 140 bpm maximum"
                  onChangeText={(t) => setPart(i, { text: t })}
                  style={s.long}
                />
                <LinkButton label="Retirer ce programme" onPress={() => setParts((l) => l.filter((_, n) => n !== i))} />
              </View>
            ))}
            <ErrorText>{missing.parts}</ErrorText>
            {parts.length < 12 && f.groups.some((g) => !placed.has(g)) ? (
              <Button
                small
                look="plain"
                icon="plus"
                label={parts.length ? "Autre groupe, autre programme" : "Ajouter un programme par groupe"}
                style={{ marginTop: 18 }}
                onPress={() => setParts((l) => [...l, { groups: [], km: "", text: "" }])}
              />
            ) : null}
            <Field
              label="À ne pas oublier"
              value={f.program.notes ?? ""}
              multiline
              maxLength={3000}
              placeholder="Eau, gels, lien du parcours Garmin"
              onChangeText={(t) => write("notes", t)}
              style={s.long}
            />
          </>
        ) : (
          <View style={{ marginTop: 16, alignItems: "flex-start" }}>
            <LinkButton label="Écrire un programme" onPress={() => setWriting(true)} />
          </View>
        )}

      </View>
      <CoverPicker value={f.cover} place={f.place} time={time ?? f.time} onChange={(cover) => set({ cover })} />
      <View style={{ paddingHorizontal: 18 }}>
        <View style={{ marginTop: 28 }}>
          <Button label={editing ? "Enregistrer" : "Publier la sortie"} busy={busy} onPress={save} />
          <ErrorText>{error}</ErrorText>
        </View>
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  part: { backgroundColor: C.white, borderRadius: 24, padding: 16, paddingTop: 0, marginTop: 18, boxShadow: `0 4px 0 ${C.line}` },
  long: { minHeight: 104, paddingTop: 14, paddingBottom: 14, lineHeight: 22, textAlignVertical: "top" },
  step: {
    width: 52,
    height: 56,
    borderRadius: 17,
    borderWidth: 2.5,
    borderColor: C.line,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
  },
});
