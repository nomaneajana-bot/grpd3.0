import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";

import type { ClubDetail, ClubSummary } from "@/shared/types";

import { post } from "./api";
import { ClubForm } from "./ClubForm";
import { plural } from "./format";
import { useSession } from "./session";
import { Avatar, Button, ErrorText, Field, Loading, Panel, Row, Section, Sheet, T, useToast } from "./ui";
import { useLoad } from "./useLoad";

/** Look for a club to join, or start one. */
export function FindClub({ onCreated }: { onCreated: (id: string) => void }) {
  const { me } = useSession();
  const toast = useToast();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const { data, error } = useLoad<{ others: ClubSummary[] }>(`clubs?q=${encodeURIComponent(q)}`);
  return (
    <>
      <Field label="Trouver un club" value={text} placeholder="Nom du club" maxLength={40} autoCorrect={false} onChangeText={setText} />
      <View style={{ marginTop: 16 }}>
        {error ? (
          <ErrorText>{error.message}</ErrorText>
        ) : !data ? (
          <Loading />
        ) : data.others.length ? (
          <Panel>
            {data.others.map((c, i) => (
              <Row
                key={c.id}
                first={!i}
                link
                left={<Avatar name={c.name} i={i} />}
                title={c.name}
                note={`${c.city}, ${plural(c.members, "membre")}`}
                onPress={() => router.push(`/club/${c.id}`)}
              />
            ))}
          </Panel>
        ) : (
          <T v="soft">{q ? `Aucun club ne s’appelle « ${q} ».` : "Aucun autre club pour l’instant."}</T>
        )}
      </View>
      <Section title="Ton propre club">
        <Button look="plain" icon="plus" label="Créer un club" onPress={() => setCreating(true)} />
      </Section>
      <Sheet open={creating} onClose={() => setCreating(false)} title="Crée ton club" text="Tu pourras inviter tes coureurs avec un lien.">
        <ClubForm
          start={{ name: "", city: me?.city ?? "Casablanca" }}
          label="Créer le club"
          onSave={async (b) => {
            const made = await post<ClubDetail>("clubs", b);
            setCreating(false);
            toast(`${made.name} est créé`);
            onCreated(made.id);
          }}
        />
      </Sheet>
    </>
  );
}
