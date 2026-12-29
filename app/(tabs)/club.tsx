import { Redirect, router, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";

import type { ClubSummary } from "@/shared/types";
import { ClubView } from "@/src/ClubView";
import { FindClub } from "@/src/FindClub";
import { useSession } from "@/src/session";
import { Button, Chip, Failed, Header, Loading, Page, Section, T, TABS } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

export default function ClubTab() {
  const { me } = useSession();
  const { choix } = useLocalSearchParams<{ choix?: string }>();
  const { data, error, reload } = useLoad<{ mine: ClubSummary[] }>(me ? "clubs" : null);
  if (!me) return <Redirect href="/" />;
  if (!data) {
    return (
      <Page title="Club" bottom={TABS}>
        <Header title="Club" />
        <View style={{ padding: 18 }}>{error ? <Failed error={error} retry={reload} /> : <Loading />}</View>
      </Page>
    );
  }
  const club = data.mine.find((c) => c.id === choix) ?? data.mine[0];
  if (!club) {
    return (
      <Page title="Club" bottom={TABS}>
        <Header title="Cours avec un club" />
        <View style={{ paddingHorizontal: 18 }}>
          <T v="soft">Un club a ses propres sorties, visibles par ses membres seulement.</T>
          <FindClub
            onCreated={(id) => {
              router.setParams({ choix: id });
              void reload();
            }}
          />
        </View>
      </Page>
    );
  }
  return (
    <ClubView
      key={club.id}
      id={club.id}
      onLeft={() => {
        router.setParams({ choix: undefined });
        void reload();
      }}
      above={
        data.mine.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, padding: 18, paddingBottom: 0, paddingTop: 24 }}>
            {data.mine.map((c) => (
              <Chip key={c.id} label={c.name} on={c.id === club.id} onPress={() => router.setParams({ choix: c.id })} />
            ))}
          </ScrollView>
        ) : null
      }
      below={
        <Section>
          <Button look="plain" icon="search" label="Trouver ou créer un autre club" onPress={() => router.push("/clubs")} />
        </Section>
      }
    />
  );
}
