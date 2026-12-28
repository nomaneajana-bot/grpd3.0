import { router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { ClubDetail, ClubSummary } from "@/shared/types";
import { post } from "@/src/api";
import { TextLink } from "@/src/AuthPage";
import { Track } from "@/src/ClubView";
import { plural } from "@/src/format";
import { Scene } from "@/src/Scene";
import { useSession } from "@/src/session";
import { C } from "@/src/theme";
import { Button, ErrorText, Failed, Loading, Logo, Page, T, useAction, useToast } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

export default function Invite() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { me } = useSession();
  const toast = useToast();
  const path = `invites/${encodeURIComponent(code)}`;
  const { data: k, error, reload } = useLoad<ClubSummary>(path);
  const { busy, error: failed, run } = useAction();
  const next = encodeURIComponent(`/c/${code}`);
  const inside = k?.status === "approved";
  return (
    <Page title={k ? `Rejoins ${k.name}` : "Invitation"} bottom={0}>
      <View style={{ flex: 1, backgroundColor: C.pink }}>
        <Track />
        <View style={{ padding: 20, paddingTop: 24 }}>
          <Logo size={28} />
          {k ? (
            <>
              <T v="hero" style={{ color: C.white, marginTop: 30 }}>
                {inside ? `Tu fais partie de ${k.name}` : `${k.name} t’invite à courir`}
              </T>
              <T v="heavy" style={{ color: C.white, marginTop: 10 }}>
                {k.city}, {plural(k.members, "membre")}
              </T>
            </>
          ) : null}
        </View>
        {!k ? (
          <View style={{ padding: 18 }}>
            {error ? <Failed error={{ ...error, code: error.code === "BAD_INVITE" ? "NOT_FOUND" : error.code }} retry={reload} /> : <Loading />}
          </View>
        ) : (
          <>
            <View style={{ flex: 1, justifyContent: "flex-end" }}>
              <Scene kind="corniche" height={300} runners={4} arrive />
            </View>
            <View style={s.foot}>
              {inside ? (
                <Button label="Voir le club" onPress={() => router.replace(`/club?choix=${k.id}`)} />
              ) : me ? (
                <Button
                  label="Rejoindre le club"
                  busy={busy}
                  onPress={() =>
                    run(async () => {
                      const c = await post<ClubDetail>(path);
                      router.replace(`/club?choix=${c.id}`);
                      toast(`Bienvenue chez ${c.name}`);
                    })
                  }
                />
              ) : (
                <>
                  <Button label="Créer mon compte et rejoindre" onPress={() => router.push(`/inscription?next=${next}`)} />
                  <TextLink href={`/connexion?next=${next}`}>J’ai déjà un compte</TextLink>
                </>
              )}
              <ErrorText>{failed}</ErrorText>
            </View>
          </>
        )}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({ foot: { backgroundColor: C.ground, padding: 18, paddingBottom: 28 } });
