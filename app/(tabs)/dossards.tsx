import { Link, Redirect, router } from "expo-router";
import { Pressable, View } from "react-native";

import type { RunSummary } from "@/shared/types";
import { Bib } from "@/src/Bib";
import { bibText, frTime, shortDate } from "@/src/format";
import { useSession } from "@/src/session";
import { Button, Empty, Failed, Header, Loading, Page, T, TABS } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

export default function Bibs() {
  const { me } = useSession();
  const { data, error, reload } = useLoad<RunSummary[]>(me ? "runs" : null);
  if (!me) return <Redirect href="/" />;
  const mine = (data ?? []).filter((r) => r.mine);
  return (
    <Page title="Mes dossards" bottom={TABS}>
      <Header title="Mes dossards" />
      <View style={{ paddingHorizontal: 18, paddingTop: 14, gap: 24 }}>
        {error && !data ? (
          <Failed error={error} retry={reload} />
        ) : !data ? (
          <Loading />
        ) : mine.length ? (
          mine.map((r) => (
            <Link key={r.id} href={`/s/${r.id}`} asChild>
              <Pressable aria-label={`${r.title}, dossard ${r.mine!.bib}${r.cancelled ? ", annulée" : ""}`}>
                <View style={r.cancelled && { opacity: 0.45 }}>
                  <Bib group={r.mine!.group} top={r.title} main={bibText(r.mine!.bib)} left={me.name} right={`${shortDate(r.date)}, ${frTime(r.time)}`} />
                </View>
                {r.cancelled ? (
                  <T v="heavy" style={{ textAlign: "center", marginTop: 8 }}>
                    Sortie annulée
                  </T>
                ) : null}
              </Pressable>
            </Link>
          ))
        ) : (
          <Empty
            kind="marina"
            title="Pas encore de dossard"
            text="Rejoins une sortie, il apparaîtra ici."
            action={<Button label="Voir les sorties" onPress={() => router.navigate("/")} />}
          />
        )}
      </View>
    </Page>
  );
}
