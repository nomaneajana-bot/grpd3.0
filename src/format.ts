import { Platform } from "react-native";

import { frDate, frTime, moroccoNow } from "@/shared/time";
import type { RunSummary } from "@/shared/types";

import type { SceneKind } from "./art";

export { frTime };
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
export const kmText = (km: number) => `${String(km).replace(".", ",")} km`;
export const bibText = (n: number) => String(n).padStart(2, "0");

export const today = () => moroccoNow().date;
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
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

/** The picture that fits the place, else the time of day */
export function sceneOf(r: Pick<RunSummary, "place" | "time">): SceneKind {
  const p = r.place.toLowerCase();
  if (/corniche|plage|phare|ain diab|aïn diab/.test(p)) return "corniche";
  if (/marina|port/.test(p) || r.time >= 19 * 60) return "marina";
  return "parc";
}

export const siteUrl = () =>
  Platform.OS === "web" ? window.location.origin : (process.env.EXPO_PUBLIC_API_URL ?? "");
export const runMessage = (r: RunSummary) =>
  `${r.title}\n${when(r.date)} à ${frTime(r.time)}, ${r.place}\n${kmText(r.km)}, ${plural(r.total, "inscrit")}\nPrends ton dossard : ${siteUrl()}/s/${r.id}`;
