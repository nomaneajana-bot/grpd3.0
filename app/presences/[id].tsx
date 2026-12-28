import { Redirect, router, useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { Attendance } from "@/shared/types";
import { cap, frTime, plural, shortDate } from "@/src/format";
import { useSession } from "@/src/session";
import { C } from "@/src/theme";
import { Avatar, Button, Empty, Failed, goBack, GroupTag, Header, Loading, Page, Panel, Row, Section, T } from "@/src/ui";
import { useLoad } from "@/src/useLoad";

export default function AttendancePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const { data, error, reload } = useLoad<Attendance>(me ? `clubs/${encodeURIComponent(id)}/attendance` : null);
  if (!me) return <Redirect href={`/connexion?next=/presences/${id}`} />;
  const taken = data?.runs.some((r) => r.taken);
  return (
    <Page title="Présences">
      <Header title="Présences" onClose={() => goBack(`/club/${id}`)} />
      <View style={{ paddingHorizontal: 18 }}>
        {!data ? (
          <View style={{ marginTop: 18 }}>{error ? <Failed error={error} retry={reload} /> : <Loading />}</View>
        ) : (
          <>
            <T v="soft">{data.name}, depuis septembre</T>
            {data.runs.length ? (
              <Section title="Les séances">
                <Panel>
                  {data.runs.map((r, i) => (
                    <Row
                      key={r.id}
                      first={!i}
                      link
                      title={r.title}
                      note={`${cap(shortDate(r.date))}, ${frTime(r.time)}`}
                      right={
                        <T v="heavy" style={!r.taken && { color: C.pink }}>
                          {r.taken ? `${r.present} sur ${r.total}` : "Appel à faire"}
                        </T>
                      }
                      onPress={() => router.push(`/appel/${r.id}`)}
                    />
                  ))}
                </Panel>
              </Section>
            ) : (
              <View style={{ marginTop: 18 }}>
                <Empty
                  kind="parc"
                  title="Aucune séance passée"
                  text="Le jour d’une séance du club, tu fais l’appel ici."
                  action={<Button label="Créer une séance" onPress={() => router.push(`/creer?club=${id}`)} />}
                />
              </View>
            )}
            {taken ? (
              <Section title="Les coureurs">
                <Panel>
                  {data.people.map((p, i) => (
                    <View key={p.id} style={[s.row, i > 0 && s.line]}>
                      <Avatar name={p.name} i={i} />
                      <View style={{ flex: 1, gap: 7 }}>
                        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                          <T v="bold" style={{ flex: 1 }}>
                            {p.name}
                          </T>
                          <T v="small">{p.total ? `${p.present} sur ${p.total}${p.excused ? `, ${plural(p.excused, "excusé")}` : ""}` : "Pas encore d’appel"}</T>
                        </View>
                        <View style={s.track} aria-hidden>
                          <View style={[s.bar, { width: `${p.total ? (100 * p.present) / p.total : 0}%` }]} />
                        </View>
                      </View>
                      {p.group ? <GroupTag group={p.group} /> : null}
                    </View>
                  ))}
                </Panel>
              </Section>
            ) : null}
          </>
        )}
      </View>
    </Page>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 12 },
  line: { borderTopWidth: 2, borderTopColor: C.well },
  track: { height: 8, borderRadius: 4, backgroundColor: C.line, overflow: "hidden" },
  bar: { height: 8, borderRadius: 4, backgroundColor: C.pink },
});
