import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { GroupDef } from "@/shared/types";

import { plural } from "./format";
import { C, colorOf } from "./theme";
import { Avatar, Button, Chip, Choice, ErrorText, Field, goBack, Header, Icon, LinkButton, Page, Panel, Section, Sheet, T, useAction, useToast } from "./ui";

type Person = { id: string; name: string; group: string | null; note?: string };

/** Lower case, without accents, so « helene » finds Hélène */
const plain = (x: string) =>
  x
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** Pick people, then a group. `kind` also offers to keep it for every session of that kind. */
export function PlaceRunners({
  title,
  text,
  back,
  people,
  groups,
  kind,
  onMove,
}: {
  title: string;
  text: string;
  back: string;
  people: Person[];
  groups: GroupDef[];
  kind?: string;
  onMove: (users: string[], group: string, always: boolean) => Promise<void>;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [find, setFind] = useState("");
  const [open, setOpen] = useState(false);
  const [always, setAlways] = useState(false);
  const { busy, error, run } = useAction();
  const toast = useToast();

  const who = plural(picked.size, "coureur");
  const found = people.filter((p) => plain(p.name).includes(plain(find.trim())));
  const flip = (ids: string[], on: boolean) => {
    const next = new Set(picked);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setPicked(next);
  };
  const move = (group: string) =>
    run(async () => {
      await onMove([...picked], group, always);
      toast(`${who} dans le groupe ${group}`);
      setPicked(new Set());
      setOpen(false);
      setAlways(false);
      setFind("");
    });

  return (
    <Page title={title} dock={picked.size ? <Button label={`Déplacer ${who}`} onPress={() => setOpen(true)} /> : undefined}>
      <Header title={title} onClose={() => goBack(back)} />
      <View style={{ paddingHorizontal: 18 }}>
        <T v="soft">{text}</T>
        {people.length > 8 ? <Field label="Chercher un coureur" value={find} placeholder="Prénom" autoCorrect={false} onChangeText={setFind} /> : null}
        {[...groups, { id: "", name: "Sans groupe" }].map((g) => {
          const list = found.filter((p) => (p.group ?? "") === g.id);
          if (!list.length) return null;
          const all = list.every((p) => picked.has(p.id));
          const name = [g.id, g.name].filter(Boolean).join(", ");
          return (
            <Section key={g.id} title={`${name} (${list.length})`} style={{ marginTop: 22 }}>
              <Panel>
                {list.map((p, i) => {
                  const on = picked.has(p.id);
                  return (
                    <Pressable key={p.id} role="checkbox" aria-checked={on} aria-label={p.name} onPress={() => flip([p.id], !on)} style={[s.row, i > 0 && s.line]}>
                      <Avatar name={p.name} i={i} />
                      <View style={{ flex: 1 }}>
                        <T v="bold">{p.name}</T>
                        {p.note ? <T v="small">{p.note}</T> : null}
                      </View>
                      <View style={[s.box, on && { backgroundColor: C.pink, borderColor: C.pink }]}>{on ? <Icon name="check" color={C.white} width={3} /> : null}</View>
                    </Pressable>
                  );
                })}
              </Panel>
              {list.length > 1 ? <LinkButton label={all ? "Tout décocher" : `Cocher les ${list.length}`} onPress={() => flip(list.map((p) => p.id), !all)} /> : null}
            </Section>
          );
        })}
        {!found.length ? <T v="soft" style={{ marginTop: 22 }}>Personne avec ce nom.</T> : null}
      </View>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Déplacer ${who}`}>
        {kind ? (
          <Choice label="Pour quand">
            <Chip label="Cette séance seulement" on={!always} onPress={() => setAlways(false)} />
            <Chip label={`Toutes les séances « ${kind} »`} on={always} onPress={() => setAlways(true)} />
          </Choice>
        ) : null}
        <Choice label="Vers le groupe">
          {groups.map((g) => (
            <Chip key={g.id} label={g.name ? `${g.id} ${g.name}` : g.id} color={colorOf(g.id)} on={false} onPress={() => busy || void move(g.id)} />
          ))}
        </Choice>
        <ErrorText>{error}</ErrorText>
        <Button look="plain" label="Fermer" onPress={() => setOpen(false)} />
      </Sheet>
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10 },
  line: { borderTopWidth: 2, borderTopColor: C.well },
  box: { width: 34, height: 34, borderRadius: 11, borderWidth: 2.5, borderColor: C.line, alignItems: "center", justifyContent: "center" },
});
