import { Redirect, router, useLocalSearchParams } from "expo-router";

import type { ClubSummary, RunDetail } from "@/shared/types";
import { post } from "@/src/api";
import { blankRun, RunForm } from "@/src/RunForm";
import { useSession } from "@/src/session";
import { goBack, Loading, Page, useToast } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

export default function NewRun() {
  const { me } = useSession();
  const { club } = useLocalSearchParams<{ club?: string }>();
  const toast = useToast();
  const { data, error } = useLoad<{ mine: ClubSummary[] }>(me ? "clubs" : null);
  if (!me) return <Redirect href="/inscription?next=/creer" />;
  if (!data && !error) {
    return (
      <Page title="Nouvelle sortie">
        <Loading />
      </Page>
    );
  }
  const clubs = data?.mine ?? [];
  const mine = clubs.some((c) => c.id === club && c.status === "approved") ? club! : null;
  return (
    <RunForm
      editing={false}
      start={{ ...blankRun(me), clubId: mine }}
      clubs={clubs}
      onClose={() => goBack()}
      onSave={async (r) => {
        const made = await post<RunDetail>("runs", r);
        router.replace(`/s/${made.id}?partager=1`);
        toast("Sortie publiée");
      }}
    />
  );
}
