import { Redirect, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import type { ClubDetail } from "@/shared/types";
import { post } from "@/src/api";
import { PlaceRunners } from "@/src/PlaceRunners";
import { useSession } from "@/src/session";
import { Failed, goBack, Header, Loading, Notice, Page } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

/** The group each runner starts in, for every session of the club */
export default function ClubGroups() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const { data: k, error, reload, setData } = useLoad<ClubDetail>(me ? `clubs/${encodeURIComponent(id)}` : null);
  if (!me) return <Redirect href={`/connexion?next=/groupes/${id}`} />;
  if (!k || !k.role || k.role === "member") {
    return (
      <Page title="Placer les coureurs">
        <Header title="Placer les coureurs" onClose={() => goBack(`/club/${id}`)} />
        <View style={{ padding: 18 }}>{k ? <Notice>Seuls les coachs du club placent les coureurs.</Notice> : error ? <Failed error={error} retry={reload} /> : <Loading />}</View>
      </Page>
    );
  }
  return (
    <PlaceRunners
      title="Placer les coureurs"
      text="Le groupe habituel de chacun. Il est repris dans chaque séance, tu n’as rien à refaire."
      back={`/club/${id}`}
      groups={k.groups}
      people={k.people.map((p) => ({
        id: p.id,
        name: p.name,
        group: p.group,
        note: Object.entries(p.byKind).map(([kind, g]) => `${kind} : ${g}`).join(", "),
      }))}
      onMove={async (users, group) => setData(await post<ClubDetail>(`clubs/${id}/groups`, { users, group }))}
    />
  );
}
