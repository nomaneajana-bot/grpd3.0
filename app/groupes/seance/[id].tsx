import { Redirect, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import type { Roll } from "@/shared/types";
import { post } from "@/src/api";
import { answerText, when } from "@/src/format";
import { PlaceRunners } from "@/src/PlaceRunners";
import { useSession } from "@/src/session";
import { Failed, goBack, Header, Loading, Page } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

/** Who runs in which group on one session */
export default function RunGroups() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const { data: r, error, reload, setData } = useLoad<Roll>(me ? `runs/${encodeURIComponent(id)}/roll` : null);
  if (!me) return <Redirect href={`/connexion?next=/groupes/seance/${id}`} />;
  if (!r) {
    return (
      <Page title="Groupes de la séance">
        <Header title="Groupes de la séance" onClose={() => goBack(`/s/${id}`)} />
        <View style={{ padding: 18 }}>{error ? <Failed error={error} retry={reload} /> : <Loading />}</View>
      </Page>
    );
  }
  return (
    <PlaceRunners
      title="Groupes de la séance"
      text={`${r.title}, ${when(r.date).toLowerCase()}. Tout le monde est déjà dans son groupe. Coche seulement ceux qui changent.`}
      back={`/s/${id}`}
      kind={r.kind}
      groups={r.groups}
      people={r.people.map((p) => ({ ...p, note: answerText(p.answer) }))}
      onMove={async (users, group, always) => setData(await post<Roll>(`runs/${r.id}/groups`, { users, group, always }))}
    />
  );
}
