import { useState } from "react";
import { View } from "react-native";

import { post } from "@/src/api";
import { AuthPage, TextLink } from "@/src/AuthPage";
import { Button, ErrorText, Field, T, useAction } from "@/src/ui";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  const submit = () =>
    run(async () => {
      await post("auth/forgot", { email });
      setSent(true);
    });
  return (
    <AuthPage title={sent ? "Regarde tes emails" : "Mot de passe oublié"}>
      <T v="soft" style={{ marginTop: 8 }}>
        {sent
          ? `Si un compte existe pour ${email.trim()}, un lien vient de partir. Il marche pendant une heure. Pense à regarder dans les spams.`
          : "Écris ton email. On t’envoie un lien pour choisir un nouveau mot de passe."}
      </T>
      {sent ? null : (
        <>
          <Field label="Email" value={email} inputMode="email" autoCapitalize="none" autoCorrect={false} autoComplete="email" onSubmitEditing={submit} onChangeText={setEmail} />
          <View style={{ marginTop: 28 }}>
            <Button label="Envoyer le lien" busy={busy} onPress={submit} />
            <ErrorText>{error}</ErrorText>
          </View>
        </>
      )}
      <TextLink replace href="/connexion">
        Retour à la connexion
      </TextLink>
    </AuthPage>
  );
}
