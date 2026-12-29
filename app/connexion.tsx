import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import type { Me } from "@/shared/types";
import { post } from "@/src/api";
import { AuthPage, safeNext, TextLink } from "@/src/AuthPage";
import { useSession } from "@/src/session";
import { Button, ErrorText, Field, useAction } from "@/src/ui";

export default function SignIn() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { me, signIn, emails } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction();
  if (me && !busy) return <Redirect href={safeNext(next)} />;
  const submit = () =>
    run(async () => {
      await signIn(await post<{ token: string; me: Me }>("auth/login", { email, password }));
      router.dismissTo(safeNext(next));
    });
  return (
    <AuthPage title="Connecte-toi">
      <Field label="Email" value={email} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" onChangeText={setEmail} />
      <Field label="Mot de passe" value={password} secureTextEntry autoComplete="current-password" onSubmitEditing={submit} onChangeText={setPassword} />
      <View style={{ marginTop: 28 }}>
        <Button label="Me connecter" busy={busy} onPress={submit} />
        <ErrorText>{error}</ErrorText>
      </View>
      {emails ? <TextLink href="/mot-de-passe-oublie">Mot de passe oublié</TextLink> : null}
      <TextLink replace href={{ pathname: "/inscription", params: next ? { next } : {} }}>
        Créer un compte
      </TextLink>
    </AuthPage>
  );
}
