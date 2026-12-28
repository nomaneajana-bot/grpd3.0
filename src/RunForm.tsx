import { useRef, useState } from "react";
import { Pressable, StyleSheet, type TextInput, View } from "react-native";

import { CITIES, type ClubSummary, GROUPS, type Me, type RunInput } from "@/shared/types";

import { Days } from "./Days";
import { addDays, kmText, today } from "./format";
import { C, F, PACE } from "./theme";
import { TimeInput } from "./TimeInput";
import { Button, Chip, Choice, ErrorText, Field, Header, Icon, Label, Page, T, useAction } from "./ui";

const PLACES: Partial<Record<string, string[]>> = {
  Casablanca: ["La Corniche", "Marina", "Parc de la Ligue arabe", "Vélodrome"],
};

export const blankRun = (me: Me): RunInput => ({
  title: "",
  place: "",
  meeting: "",
  city: me.city,
  date: addDays(today(), 1),
  time: 7 * 60,
  km: 8,
  groups: [...GROUPS],
  clubId: null,
});

export function RunForm({ start, clubs, editing, onSave, onClose }: { start: RunInput; clubs: ClubSummary[]; editing: boolean; onSave: (r: RunInput) => Promise<void>; onClose: () => void }) {
  const [f, setF] = useState(start);
  const [time, setTime] = useState<number | null>(start.time);
  const [missing, setMissing] = useState<{ title?: string; place?: string; time?: string }>({});
  const title = useRef<TextInput>(null);
  const place = useRef<TextInput>(null);
  const { busy, error, run } = useAction();
  const set = (more: Partial<RunInput>) => setF((x) => ({ ...x, ...more }));

  const month = Array.from({ length: 30 }, (_, i) => addDays(today(), i));
  const days = month.includes(start.date) ? month : [...month, start.date].sort();
  const mine = clubs.filter((c) => c.status === "approved");

  const save = () => {
    const m: typeof missing = {};
    if (!f.title.trim()) m.title = "Donne un nom à ta sortie pour que les autres la reconnaissent.";
    if (!f.place.trim()) m.place = "Dis où vous courez.";
    if (time === null) m.time = "Choisis une heure de départ.";
    setMissing(m);
    if (m.title) return title.current?.focus();
    if (m.place) return place.current?.focus();
    if (time === null) return;
    void run(() => onSave({ ...f, time }));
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
          <View style={{ flex: 1.25, marginTop: 20 }}>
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

        <Choice label="Groupes d’allure">
          {GROUPS.map((g) => {
            const on = f.groups.includes(g);
            return (
              <Chip
                key={g}
                label={`${g}, ${PACE[g].pace}`}
                on={on}
                color={PACE[g].color}
                onPress={() => {
                  // At least one group stays on.
                  if (on && f.groups.length === 1) return;
                  set({ groups: GROUPS.filter((x) => (x === g ? !on : f.groups.includes(x))) });
                }}
              />
            );
          })}
        </Choice>

        {mine.length ? (
          <Choice label="Qui peut venir">
            <Chip label="Tout le monde" on={!f.clubId} onPress={() => set({ clubId: null })} />
            {mine.map((c) => (
              <Chip key={c.id} label={`Club ${c.name}`} on={f.clubId === c.id} onPress={() => set({ clubId: c.id })} />
            ))}
          </Choice>
        ) : null}

        <View style={{ marginTop: 28 }}>
          <Button label={editing ? "Enregistrer" : "Publier la sortie"} busy={busy} onPress={save} />
          <ErrorText>{error}</ErrorText>
        </View>
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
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
