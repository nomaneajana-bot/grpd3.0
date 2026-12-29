import { Platform } from "react-native";

import { addDays, frDate, frTime, moroccoNow } from "@/shared/time";
import type { Answer, Cover, Part, RunSummary } from "@/shared/types";


export { addDays, frTime };
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
export const kmText = (km: number) => `${String(km).replace(".", ",")} km`;
export const bibText = (n: number) => String(n).padStart(2, "0");

export const today = () => moroccoNow().date;
const part = (date: string, o: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("fr-FR", { ...o, timeZone: "UTC" });

export const dayNumber = (date: string) => String(Number(date.slice(8)));
export const weekday = (date: string) => part(date, { weekday: "short" }).replace(".", "");
export const shortDate = (date: string) => part(date, { weekday: "short", day: "numeric", month: "short" });

/** « Aujourd’hui », « Demain », or the full day */
export function when(date: string) {
  const t = today();
  return date === t ? "Aujourd’hui" : date === addDays(t, 1) ? "Demain" : cap(frDate(date));
}
/** Shorter, for the big title: « Dimanche » within the week */
export function whenShort(date: string) {
  const t = today();
  if (date <= addDays(t, 1)) return when(date);
  return cap(date < addDays(t, 7) ? part(date, { weekday: "long" }) : part(date, { day: "numeric", month: "long" }));
}

/** The chosen cover, else the picture that fits the place, else the time of day */
export function sceneOf(r: Pick<RunSummary, "place" | "time" | "cover">): Cover {
  if (r.cover) return r.cover;
  const p = r.place.toLowerCase();
  if (/corniche|plage|phare|ain diab|aïn diab/.test(p)) return "corniche";
  if (/stade|piste|vélodrome|velodrome/.test(p)) return "piste";
  if (/for[êe]t|bouskoura/.test(p)) return "foret";
  if (/colline|montagne|atlas/.test(p)) return "collines";
  if (/marina|\bport\b/.test(p) || r.time >= 19 * 60) return "marina";
  return "parc";
}

export const siteUrl = () =>
  Platform.OS === "web" ? window.location.origin : (process.env.EXPO_PUBLIC_API_URL ?? "");
/** « 6 à 12 km » when the groups run different distances */
export function runKm(r: Pick<RunSummary, "km" | "program">) {
  const each = (r.program.parts ?? []).flatMap((p) => p.km ?? []);
  const low = Math.min(...each, r.km);
  return low < r.km ? `${String(low).replace(".", ",")} à ${kmText(r.km)}` : kmText(r.km);
}

export const partTitle = (p: Pick<Part, "groups">) =>
  `${p.groups.length > 1 ? "Groupes" : "Groupe"} ${p.groups.length > 1 ? `${p.groups.slice(0, -1).join(", ")} et ${p.groups.at(-1)}` : p.groups[0]}`;

/** The program as plain text, with WhatsApp's *bold* */
export const programText = (r: RunSummary) =>
  [
    r.program.all,
    ...(r.program.parts ?? []).map((p) => `*${partTitle(p)}${p.km ? `, ${kmText(p.km)}` : ""}*${p.text ? `\n${p.text}` : ""}`),
    r.program.notes && `*À ne pas oublier*\n${r.program.notes}`,
  ]
    .filter(Boolean)
    .join("\n\n")
    .replace(/\*\*/g, "*");
export const runMessage = (r: RunSummary) => {
  const program = programText(r);
  return `${r.title}\n${when(r.date)} à ${frTime(r.time)}, ${r.place}\n${runKm(r)}, ${plural(r.total, "inscrit")}\n${program ? `\n${program}\n\n` : ""}Prends ton dossard : ${siteUrl()}/s/${r.id}`;
};
/** Every session of the next seven days, to send to the club in one go */
export const weekMessage = (club: string, runs: RunSummary[]) =>
  [
    `Programme de la semaine, ${club}`,
    ...runs.map((r) =>
      [`${cap(frDate(r.date))}, ${frTime(r.time)}, ${r.place}`, `${r.title}, ${runKm(r)}`, programText(r), `${siteUrl()}/s/${r.id}`].filter(Boolean).join("\n"),
    ),
  ].join("\n\n");

/** A reply, as the coach reads it */
export const answerText = (a: Answer) => (a === "yes" ? "Inscrit" : a === "no" ? "Prévenu, ne vient pas" : "Sans réponse");
