import { Redirect, router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { KINDS, type ClubSummary, type RunDetail } from "@/shared/types";
import { api } from "@/src/api";
import { RunForm } from "@/src/RunForm";
import { useSession } from "@/src/session";
import { Failed, goBack, Header, Loading, Page, useToast } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

export default function EditRun() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const toast = useToast();
  const { data: r, error, reload } = useLoad<RunDetail>(me ? `runs/${encodeURIComponent(id)}` : null);
  const clubs = useLoad<{ mine: ClubSummary[] }>(me ? "clubs" : null);
  if (!me) return <Redirect href={`/connexion?next=/modifier/${id}`} />;
  if (r && (!r.canManage || r.cancelled || r.past)) return <Redirect href={`/s/${id}`} />;
  if (!r || (!clubs.data && !clubs.error)) {
    return (
      <Page title="Modifier la sortie">
        <Header title="Modifier la sortie" onClose={() => goBack(`/s/${id}`)} />
        <View style={{ padding: 18 }}>{error ? <Failed error={error} retry={reload} /> : <Loading />}</View>
      </Page>
    );
  }
  return (
    <RunForm
      editing
      start={{
        title: r.title,
        place: r.place,
        meeting: r.meeting === r.place ? "" : r.meeting,
        city: r.city,
        date: r.date,
        time: r.time,
        km: r.km,
        kind: KINDS.find((k) => k === r.kind) ?? "Footing",
        cover: r.cover,
        program: r.program,
        groups: r.groups.map((g) => g.id),
        clubId: r.clubOnly ? (r.club?.id ?? null) : null,
      }}
      clubs={clubs.data?.mine ?? []}
      onClose={() => goBack(`/s/${id}`)}
      onSave={async (body) => {
        const x = await api<{ notified: number; sent: boolean }>("PATCH", `runs/${r.id}`, body);
        router.dismissTo(`/s/${r.id}`);
        toast(x.notified && x.sent ? "Sortie mise à jour, les inscrits sont prévenus" : "Sortie mise à jour");
      }}
    />
  );
}
