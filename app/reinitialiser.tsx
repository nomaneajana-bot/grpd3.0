import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import type { Me } from "@/shared/types";
import { post } from "@/src/api";
import { AuthPage, TextLink } from "@/src/AuthPage";
import { useSession } from "@/src/session";
import { Button, ErrorText, Field, useAction, useToast } from "@/src/ui";

export default function Reset() {
  const { jeton } = useLocalSearchParams<{ jeton?: string }>();
  const { signIn } = useSession();
  const toast = useToast();
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction();
  const submit = () =>
    run(async () => {
      await signIn(await post<{ token: string; me: Me }>("auth/reset", { token: jeton ?? "?", password }));
      router.replace("/");
      toast("Nouveau mot de passe enregistré");
    });
  return (
    <AuthPage title="Nouveau mot de passe">
      <Field
        label="Mot de passe"
        value={password}
        secureTextEntry
        autoComplete="new-password"
        hint="Au moins 8 caractères. Tes autres appareils seront déconnectés."
        onSubmitEditing={submit}
        onChangeText={setPassword}
      />
      <View style={{ marginTop: 28 }}>
        <Button label="Enregistrer" busy={busy} onPress={submit} />
        <ErrorText>{error}</ErrorText>
      </View>
      <TextLink replace href="/mot-de-passe-oublie">
        Demander un nouveau lien
      </TextLink>
    </AuthPage>
  );
}
