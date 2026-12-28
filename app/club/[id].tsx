import { Redirect, router, useLocalSearchParams } from "expo-router";

import { ClubView } from "@/src/ClubView";
import { useSession } from "@/src/session";
import { goBack } from "@/src/ui";

export default function ClubPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  if (!me) return <Redirect href={`/connexion?next=/club/${id}`} />;
  return <ClubView id={id} onBack={() => goBack("/club")} onLeft={() => router.dismissTo("/club")} />;
}
