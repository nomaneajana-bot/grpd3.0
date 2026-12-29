import { createElement } from "react";
import { View } from "react-native";

import { C, F } from "./theme";
import { Label } from "./ui";

import type { TimeProps } from "./TimeInput";

/** The browser's own time picker */
export const TimeInput = ({ value, onChange }: TimeProps) => (
  <View style={{ marginTop: 20 }}>
    <Label>Départ</Label>
    {createElement("input", {
      type: "time",
      "aria-label": "Départ",
      defaultValue: value === null ? "" : `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`,
      onChange: (e: { target: { value: string } }) => {
        const [h, m] = e.target.value.split(":").map(Number);
        onChange(e.target.value ? h * 60 + m : null);
      },
      style: {
        boxSizing: "border-box",
        width: "100%",
        height: 56,
        borderRadius: 17,
        border: `2.5px solid ${C.line}`,
        background: C.white,
        padding: "0 13px",
        fontFamily: F.bold,
        fontSize: 16,
        color: C.ink,
      },
    })}
  </View>
);
