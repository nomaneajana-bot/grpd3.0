import { useState } from "react";

import { CITIES } from "@/shared/types";

import { Button, Chip, Choice, ErrorText, Field, useAction } from "./ui";

export function ClubForm({ start, label, onSave }: { start: { name: string; city: string }; label: string; onSave: (c: { name: string; city: string }) => Promise<void> }) {
  const [f, setF] = useState(start);
  const { busy, error, run } = useAction();
  const save = () => run(() => onSave(f));
  return (
    <>
      <Field label="Nom du club" value={f.name} maxLength={40} placeholder="Corniche Runners" onSubmitEditing={save} onChangeText={(name) => setF({ ...f, name })} />
      <Choice label="Ville">
        {CITIES.map((c) => (
          <Chip key={c} label={c} on={f.city === c} onPress={() => setF({ ...f, city: c })} />
        ))}
      </Choice>
      <Button label={label} busy={busy} onPress={save} style={{ marginTop: 14 }} />
      <ErrorText>{error}</ErrorText>
    </>
  );
}
