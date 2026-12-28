import { useState } from "react";

import { Field } from "./ui";

export const toText = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export function toMinutes(t: string): number | null {
  const m = t.trim().match(/^(\d{1,2})\s*[:h]\s*(\d{2})$/);
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}

export type TimeProps = { value: number | null; onChange: (m: number | null) => void };

export function TimeInput({ value, onChange }: TimeProps) {
  const [text, setText] = useState(value === null ? "" : toText(value));
  return (
    <Field
      label="Départ"
      value={text}
      placeholder="07:00"
      keyboardType="numbers-and-punctuation"
      onChangeText={(t) => {
        setText(t);
        onChange(toMinutes(t));
      }}
    />
  );
}
