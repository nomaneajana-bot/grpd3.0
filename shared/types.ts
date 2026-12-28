// What the server sends and the app reads. Both sides import this file.

export const GROUPS = ["A", "B", "C", "D"] as const;
export type Group = (typeof GROUPS)[number];

export const CITIES = [
  "Casablanca",
  "Rabat",
  "Marrakech",
  "Tanger",
  "Agadir",
  "Fès",
  "Meknès",
  "Kénitra",
  "Mohammédia",
  "El Jadida",
  "Tétouan",
  "Oujda",
] as const;

export type Me = {
  id: string;
  email: string;
  name: string;
  city: string;
  group: Group;
};

export type Runner = { id: string; name: string; group: Group; bib: number };

export type RunSummary = {
  id: string;
  title: string;
  place: string;
  meeting: string;
  city: string;
  /** YYYY-MM-DD, local day of the run */
  date: string;
  /** Minutes after midnight */
  time: number;
  km: number;
  groups: Group[];
  counts: Record<Group, number>;
  total: number;
  host: { id: string; name: string };
  club: { id: string; name: string } | null;
  clubOnly: boolean;
  cancelled: boolean;
  mine: { group: Group; bib: number } | null;
  /** First few names, only for signed-in people */
  names: string[];
};

export type RunDetail = RunSummary & {
  /** Null when the visitor is signed out */
  runners: Runner[] | null;
  canManage: boolean;
  past: boolean;
};

export type ClubRole = "admin" | "coach" | "member";
export type ClubStatus = "approved" | "pending";

export type ClubSummary = {
  id: string;
  name: string;
  city: string;
  members: number;
  status: ClubStatus | null;
  role: ClubRole | null;
};

export type ClubPerson = { id: string; name: string; role: ClubRole };

export type ClubDetail = ClubSummary & {
  people: ClubPerson[];
  requests: ClubPerson[];
  runs: RunSummary[];
};

export type RunInput = {
  title: string;
  place: string;
  meeting: string;
  city: string;
  date: string;
  time: number;
  km: number;
  groups: Group[];
  clubId: string | null;
};

export type ApiEnvelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };
