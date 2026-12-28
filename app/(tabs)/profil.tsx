import { Redirect, router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { CITIES, GROUP_DEFS, type Group, type Me } from "@/shared/types";
import { api } from "@/src/api";
import { Bib } from "@/src/Bib";
import { useSession } from "@/src/session";
import { colorOf } from "@/src/theme";
import { Button, Chip, Choice, ErrorText, Field, Header, Page, Panel, Row, Section, Sheet, T, TABS, useAction, useToast } from "@/src/ui";

export default function Profile() {
  const { me } = useSession();
  return me ? <Form key={me.id} me={me} /> : <Redirect href="/" />;
}

function Form({ me }: { me: Me }) {
  const { setMe, signOut, forget } = useSession();
  const toast = useToast();
  const [name, setName] = useState(me.name);
  const [city, setCity] = useState(me.city);
  const [group, setGroup] = useState<Group>(me.group);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");
  const save = useAction();
  const leave = useAction();
  const changed = name.trim() !== me.name || city !== me.city || group !== me.group;
  const submit = () =>
    save.run(async () => {
      const next = await api<Me>("PATCH", "me", { name, city, group });
      setMe(next);
      setName(next.name);
      toast("Profil enregistré");
    });
  const remove = () =>
    leave.run(async () => {
      await api("DELETE", "me", { password });
      setDeleting(false);
      await forget();
      router.replace("/");
      toast("Ton compte est supprimé");
    });
  return (
    <Page title="Mon profil" bottom={TABS}>
      <Header title="Mon profil" />
      <View style={{ paddingHorizontal: 18, paddingTop: 12 }}>
        <Bib size={100} group={group} top={city} main={name.trim() || "?"} left={`Groupe ${group}`} right={`${GROUP_DEFS.find((g) => g.id === group)!.pace} /km`} />
        <Field label="Prénom" value={name} maxLength={24} autoComplete="given-name" onSubmitEditing={submit} onChangeText={setName} />
        <Choice label="Ma ville">
          {CITIES.map((c) => (
            <Chip key={c} label={c} on={city === c} onPress={() => setCity(c)} />
          ))}
        </Choice>
        <Choice label="Mon allure habituelle">
          {GROUP_DEFS.map(({ id: g, pace }) => (
            <Chip key={g} label={`${g}, ${pace}`} on={group === g} color={colorOf(g)} onPress={() => setGroup(g)} />
          ))}
        </Choice>
        {changed ? <Button label="Enregistrer" busy={save.busy} onPress={submit} style={{ marginTop: 24 }} /> : null}
        <ErrorText>{save.error}</ErrorText>
        <Section title="Mon compte">
          <Panel>
            <View style={{ paddingVertical: 14 }}>
              <T v="small">Email</T>
              <T v="bold">{me.email}</T>
            </View>
            <Row icon="doc" title="Conditions d’utilisation" link onPress={() => router.push("/conditions")} />
            <Row icon="doc" title="Confidentialité" link onPress={() => router.push("/confidentialite")} />
            <Row
              icon="out"
              title="Me déconnecter"
              onPress={async () => {
                await signOut();
                router.replace("/");
              }}
            />
            <Row icon="bin" title="Supprimer mon compte" onPress={() => setDeleting(true)} />
          </Panel>
        </Section>
      </View>
      <Sheet
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Supprimer ton compte ?"
        text="Ton profil et tes dossards seront effacés pour toujours. Les sorties que tu organises seront annulées."
      >
        <Field label="Ton mot de passe" value={password} secureTextEntry autoComplete="current-password" onSubmitEditing={remove} onChangeText={setPassword} error={leave.error} />
        <Button label="Supprimer mon compte" busy={leave.busy} onPress={remove} />
        <Button look="plain" label="Garder mon compte" onPress={() => setDeleting(false)} />
      </Sheet>
    </Page>
  );
}
