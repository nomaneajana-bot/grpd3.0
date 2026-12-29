// What the server sends and the app reads. Both sides import this file.

export const GROUPS = ["A", "B", "C", "D"] as const;
export type Group = (typeof GROUPS)[number];

/** The drawings a run can have as its cover */
export const COVERS = ["corniche", "marina", "parc", "piste", "foret", "collines"] as const;
export type Cover = (typeof COVERS)[number];

/** A training group. The id is short because it is what the coloured tag shows. */
export type GroupDef = { id: string; name: string; pace: string };

/** The groups of open runs, and of a club until it sets its own */
export const GROUP_DEFS: (GroupDef & { id: Group })[] = [
  { id: "A", name: "Rapide", pace: "4:30 à 5:00" },
  { id: "B", name: "Soutenu", pace: "5:00 à 5:45" },
  { id: "C", name: "Tranquille", pace: "5:45 à 6:30" },
  { id: "D", name: "Découverte", pace: "6:30 à 7:30" },
];

/** What a run is for */
export const KINDS = ["Footing", "Fractionné", "Seuil", "Côtes", "Sortie longue", "Récupération", "Renforcement"] as const;
export type Kind = (typeof KINDS)[number];

/** What some groups run. One part can be for several groups. */
export type Part = { groups: string[]; km?: number; text: string };
/** `all` is for everyone, `notes` is what to bring and know */
export type Program = { all?: string; parts?: Part[]; notes?: string };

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

export type Runner = { id: string; name: string; group: string; bib: number };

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
  kind: string;
  /** Null: the app picks one from the place and time */
  cover: Cover | null;
  program: Program;
  groups: GroupDef[];
  counts: Record<string, number>;
  total: number;
  host: { id: string; name: string };
  club: { id: string; name: string } | null;
  clubOnly: boolean;
  cancelled: boolean;
  mine: { group: string; bib: number } | null;
  /** First few names, only for signed-in people */
  names: string[];
};

export type RunDetail = RunSummary & {
  /** Null when the visitor is signed out */
  runners: Runner[] | null;
  canManage: boolean;
  /** The viewer coaches this run's club, so can see replies and take attendance */
  staff: boolean;
  /** The group that fits the viewer best: the club's, else their usual pace */
  usual: string;
  /** What the viewer answered, for club runs: null means no answer yet */
  answer: Answer;
  /** Club members are asked whether they come */
  asks: boolean;
  past: boolean;
};

/** Coming, not coming, or no answer yet */
export type Answer = "yes" | "no" | null;

export type RollPerson = {
  id: string;
  name: string;
  /** Their group on this run */
  group: string | null;
  answer: Answer;
  present: boolean | null;
};
export type Roll = {
  id: string;
  title: string;
  date: string;
  time: number;
  kind: string;
  groups: GroupDef[];
  /** From the day of the run onwards */
  open: boolean;
  taken: boolean;
  people: RollPerson[];
};

/** This season for a club, for its coaches */
export type Attendance = {
  name: string;
  runs: { id: string; title: string; date: string; time: number; taken: boolean; present: number; excused: number; total: number }[];
  people: { id: string; name: string; group: string | null; present: number; excused: number; total: number }[];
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
  groups: GroupDef[];
};

export type ClubPerson = { id: string; name: string; role: ClubRole; group: string | null; /** Another group for some kinds of session */ byKind: Record<string, string> };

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
  kind: Kind;
  cover: Cover | null;
  program: Program;
  /** Group ids */
  groups: string[];
  clubId: string | null;
};

export type ApiEnvelope<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string } };
