import { Redirect, router } from "expo-router";
import { View } from "react-native";

import { FindClub } from "@/src/FindClub";
import { useSession } from "@/src/session";
import { goBack, Header, Page } from "@/src/ui";

export default function Clubs() {
  const { me } = useSession();
  if (!me) return <Redirect href="/connexion?next=/clubs" />;
  return (
    <Page title="Clubs">
      <Header title="Les clubs" onClose={() => goBack("/club")} />
      <View style={{ paddingHorizontal: 18 }}>
        <FindClub onCreated={(id) => router.dismissTo(`/club?choix=${id}`)} />
      </View>
    </Page>
  );
}
