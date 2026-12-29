import { Redirect, router, useLocalSearchParams } from "expo-router";

import { type ClubSummary, KINDS, type RunDetail } from "@/shared/types";
import { post } from "@/src/api";
import { addDays, today } from "@/src/format";
import { blankRun, RunForm } from "@/src/RunForm";
import { useSession } from "@/src/session";
import { goBack, Loading, Page, useToast } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

/** The same weekday, on the next date still to come */
function nextDate(date: string) {
  let d = date;
  while (d <= today()) d = addDays(d, 7);
  return d === date ? addDays(d, 7) : d;
}

export default function NewRun() {
  const { me } = useSession();
  const { club, copie } = useLocalSearchParams<{ club?: string; copie?: string }>();
  const toast = useToast();
  const { data, error } = useLoad<{ mine: ClubSummary[] }>(me ? "clubs" : null);
  const old = useLoad<RunDetail>(me && copie ? `runs/${encodeURIComponent(copie)}` : null);
  if (!me) return <Redirect href="/inscription?next=/creer" />;
  if ((!data && !error) || (copie && !old.data && !old.error)) {
    return (
      <Page title="Nouvelle sortie">
        <Loading />
      </Page>
    );
  }
  const clubs = data?.mine ?? [];
  const inClub = (id?: string) => clubs.find((c) => c.id === id && c.status === "approved");
  const r = old.data;
  const target = inClub(r ? r.club?.id : club);
  const blank = blankRun(me, target);
  return (
    <RunForm
      editing={false}
      start={
        r
          ? {
              ...blank,
              title: r.title,
              place: r.place,
              meeting: r.meeting === r.place ? "" : r.meeting,
              city: r.city,
              date: nextDate(r.date),
              time: r.time,
              km: r.km,
              kind: KINDS.find((k) => k === r.kind) ?? "Footing",
              cover: r.cover,
              program: r.program,
              groups: r.groups.map((g) => g.id),
            }
          : blank
      }
      clubs={clubs}
      onClose={() => goBack()}
      onSave={async (x) => {
        const made = await post<RunDetail>("runs", x);
        router.replace(`/s/${made.id}?partager=1`);
        toast("Sortie publiée");
      }}
    />
  );
}
