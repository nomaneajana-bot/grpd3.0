import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { CITIES, GROUP_DEFS, type Group, type Me } from "@/shared/types";
import { post } from "@/src/api";
import { AuthPage, safeNext, TextLink } from "@/src/AuthPage";
import { useSession } from "@/src/session";
import { colorOf } from "@/src/theme";
import { Button, Chip, Choice, ErrorText, Field, T, useAction } from "@/src/ui";

export default function SignUp() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { me, signIn } = useSession();
  const [f, setF] = useState({ name: "", email: "", password: "", city: "Casablanca" as string, group: "C" as Group });
  const { busy, error, run } = useAction();
  if (me && !busy) return <Redirect href={safeNext(next)} />;
  const submit = () =>
    run(async () => {
      await signIn(await post<{ token: string; me: Me }>("auth/register", f));
      router.dismissTo(safeNext(next));
    });
  return (
    <AuthPage title="Crée ton compte">
      <Field label="Prénom" value={f.name} maxLength={24} autoComplete="given-name" onChangeText={(name) => setF({ ...f, name })} />
      <Field
        label="Email"
        value={f.email}
        inputMode="email"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        placeholder="toi@exemple.com"
        onChangeText={(email) => setF({ ...f, email })}
      />
      <Field
        label="Mot de passe"
        value={f.password}
        secureTextEntry
        autoComplete="new-password"
        hint="Au moins 8 caractères."
        onSubmitEditing={submit}
        onChangeText={(password) => setF({ ...f, password })}
      />
      <Choice label="Ta ville">
        {CITIES.map((c) => (
          <Chip key={c} label={c} on={f.city === c} onPress={() => setF({ ...f, city: c })} />
        ))}
      </Choice>
      <Choice label="Ton allure habituelle, au kilomètre">
        {GROUP_DEFS.map(({ id: g, pace }) => (
          <Chip key={g} label={`${g}, ${pace}`} on={f.group === g} color={colorOf(g)} onPress={() => setF({ ...f, group: g })} />
        ))}
      </Choice>
      <View style={{ marginTop: 28 }}>
        <Button label="Créer mon compte" busy={busy} onPress={submit} />
        <ErrorText>{error}</ErrorText>
      </View>
      <TextLink replace href={{ pathname: "/connexion", params: next ? { next } : {} }}>
        J’ai déjà un compte
      </TextLink>
      <T v="small" style={{ textAlign: "center", marginTop: 6 }}>
        En créant ton compte, tu acceptes les conditions d’utilisation et la politique de confidentialité.
      </T>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 20 }}>
        <TextLink href="/conditions">Conditions</TextLink>
        <TextLink href="/confidentialite">Confidentialité</TextLink>
      </View>
    </AuthPage>
  );
}
