import type { Group } from "@/shared/types";

/** One place to change the look: colours, type and pace groups. */
export const C = {
  pink: "#e6194f",
  pinkDark: "#9c0c35",
  ink: "#062b3a",
  inkSoft: "#3d5a66",
  sun: "#ffdd33",
  sunDark: "#c99b00",
  mist: "#bfe9e5",
  ground: "#e1f5f2",
  well: "#eef8f6",
  line: "#cfe6e2",
  white: "#ffffff",
  error: "#b80f3e",
};

export const F = {
  medium: "Archivo-Medium",
  bold: "Archivo-Bold",
  heavy: "Archivo-Heavy",
  title: "Archivo-Title",
  logo: "Archivo-Logo",
  bib: "Archivo-Bib",
};

export const FONTS = {
  [F.medium]: require("../assets/fonts/Archivo-Medium.ttf"),
  [F.bold]: require("../assets/fonts/Archivo-Bold.ttf"),
  [F.heavy]: require("../assets/fonts/Archivo-Heavy.ttf"),
  [F.title]: require("../assets/fonts/Archivo-Title.ttf"),
  [F.logo]: require("../assets/fonts/Archivo-Logo.ttf"),
  [F.bib]: require("../assets/fonts/Archivo-Bib.ttf"),
};

export const PACE: Record<Group, { color: string; pace: string; label: string }> = {
  A: { color: "#ff7a1a", pace: "4:30 à 5:00", label: "Rapide" },
  B: { color: "#ffc91f", pace: "5:00 à 5:45", label: "Soutenu" },
  C: { color: "#1fcf9a", pace: "5:45 à 6:30", label: "Tranquille" },
  D: { color: "#3f8cff", pace: "6:30 à 7:30", label: "Découverte" },
};

export const FACES = ["#ffb3c6", "#ffe98a", "#a5efe9", "#ffc9a1", "#bcd7ff"];

/** The app is a phone column, also on a computer. */
export const WIDTH = 440;
