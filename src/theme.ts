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

const LETTER: Record<string, string> = { M: "#b79cff", A: "#ff7a1a", B: "#ffc91f", C: "#1fcf9a", D: "#3f8cff" };
const OTHER = ["#ff8fb0", "#7fdcf2", "#c8e04b", "#f2a65a"];
/** A group's colour goes by its first letter, so B1 and B2 match. */
export const colorOf = (id: string) => LETTER[id[0]] ?? OTHER[(id.charCodeAt(0) || 0) % OTHER.length];

export const FACES = ["#ffb3c6", "#ffe98a", "#a5efe9", "#ffc9a1", "#bcd7ff"];

/** The app is a phone column, also on a computer. */
export const WIDTH = 440;
