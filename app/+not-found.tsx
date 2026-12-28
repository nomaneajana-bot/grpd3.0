import { router } from "expo-router";
import { View } from "react-native";

import { Button, Empty, Page } from "@/src/ui";

export default function NotFound() {
  return (
    <Page title="Page introuvable">
      <View style={{ flex: 1, justifyContent: "center", padding: 18 }}>
        <Empty
          kind="parc"
          title="Cette page n’existe pas"
          text="Le lien est peut-être incomplet. Demande-le à nouveau à la personne qui te l’a envoyé."
          action={<Button label="Voir les sorties" onPress={() => router.replace("/")} />}
        />
      </View>
    </Page>
  );
}
