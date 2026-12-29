import { Prisma, type ClubMembership, type Session, type SessionAttendance } from "@prisma/client";
import { z } from "zod";

import {
  CITIES,
  COVERS,
  GROUPS,
  KINDS,
  type Answer,
  GROUP_DEFS,
  type GroupDef,
  type Part,
  type Program,
  type Roll,
  type RunDetail,
  type RunSummary,
} from "../../shared/types";
import { sendMails } from "../email";
import { ApiError, forbidden, notFound, type Handler } from "../http";
import { prisma } from "../prisma";
import { frDate, frTime, isRealDate, moroccoNow } from "../../shared/time";

type Row = Session & {
  attendance: SessionAttendance[];
  club: { id: string; name: string; groups: Prisma.JsonValue } | null;
};
const include = {
  attendance: { where: { status: "joined" }, orderBy: [{ bibNumber: "asc" }, { createdAt: "asc" }] },
  club: { select: { id: true, name: true, groups: true } },
} satisfies Prisma.SessionInclude;

const GONE = "Ancien membre";

export async function namesOf(ids: string[]): Promise<Map<string, string>> {
  const users = await prisma.appUser.findMany({
    where: { id: { in: [...new Set(ids)] } },
    select: { id: true, displayName: true, email: true },
  });
  return new Map(users.map((u) => [u.id, u.displayName ?? u.email.split("@")[0]]));
}

export const clubIdsOf = async (userId: string | null) =>
  userId
    ? (
        await prisma.clubMembership.findMany({
          where: { userId, status: "approved" },
          select: { clubId: true },
        })
      ).map((m) => m.clubId)
    : [];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const asId = (v: unknown) => (typeof v === "string" && v.length > 0 && v.length <= 3 ? v : null);

/** Older rows hold { id, label } or plain letters; new ones hold { id, name, pace }. */
function defsIn(v: unknown): GroupDef[] {
  return (Array.isArray(v) ? v : []).flatMap((g) => {
    const x: Record<string, unknown> = isObject(g) ? g : { id: g };
    const id = asId(x.id);
    return id ? [{ id, name: str(x.name), pace: str(x.pace) }] : [];
  });
}

/** A club's own groups, or the app's until it sets some */
export function clubGroups(v: unknown): GroupDef[] {
  const own = defsIn(v);
  return own.length ? own : GROUP_DEFS;
}

type Placed = Pick<ClubMembership, "homeGroupId" | "kindGroups">;

/** Someone's other groups by kind of session, without those the club has removed */
export const kindGroupsOf = (m: Placed, known: GroupDef[]): Record<string, string> =>
  Object.fromEntries(
    Object.entries(isObject(m.kindGroups) ? m.kindGroups : {}).filter((e): e is [string, string] => known.some((g) => g.id === e[1])),
  );

/** The group someone starts in on a kind of session */
export const groupFor = (m: Placed, kind: string, known: GroupDef[]) => kindGroupsOf(m, known)[kind] ?? m.homeGroupId;

type Grouped = { paceGroups: unknown; club?: { groups: unknown } | null };

const idsOf = (s: Pick<Grouped, "paceGroups">): string[] => {
  const ids = defsIn(s.paceGroups).map((g) => g.id);
  return ids.length ? ids : [...GROUPS];
};

/** A run's groups, in the club's order and with its current names */
export function groupsOf(s: Grouped): GroupDef[] {
  const ids = idsOf(s);
  const now = clubGroups(s.club?.groups);
  const kept = defsIn(s.paceGroups);
  return ids
    .map((id) => [now, GROUP_DEFS, kept].flat().find((g) => g.id === id)!)
    .sort((a, b) => rank(a.id, now) - rank(b.id, now));
}

/** 0 is the fastest group, 1 the gentlest. An unknown one counts as C. */
function rank(id: string | null | undefined, order: GroupDef[]) {
  const at = order.findIndex((g) => g.id === id);
  if (at >= 0) return order.length > 1 ? at / (order.length - 1) : 0;
  const letter = (GROUPS as readonly string[]).indexOf(id?.[0] ?? "");
  return (letter < 0 ? 2 : letter) / 3;
}

const nearest = (id: string | null | undefined, groups: GroupDef[], order: GroupDef[]) =>
  groups.find((g) => g.id === id)?.id ??
  [...groups].sort(
    (a, b) => Math.abs(rank(a.id, order) - rank(id, order)) - Math.abs(rank(b.id, order) - rank(id, order)),
  )[0].id;

/** Puts someone in the run's group closest to theirs */
export function placer(s: Grouped) {
  const groups = groupsOf(s);
  const order = clubGroups(s.club?.groups);
  return (id: string | null | undefined) => nearest(id, groups, order);
}

function programOf(v: unknown): Program {
  if (!isObject(v)) return {};
  const parts = (Array.isArray(v.parts) ? v.parts : []).filter(isObject).map(
    (p): Part => ({
      groups: (Array.isArray(p.groups) ? p.groups : []).filter((g): g is string => asId(g) !== null),
      ...(typeof p.km === "number" ? { km: p.km } : {}),
      text: str(p.text),
    }),
  );
  return {
    ...(str(v.all) ? { all: str(v.all) } : {}),
    ...(parts.length ? { parts } : {}),
    ...(str(v.notes) ? { notes: str(v.notes) } : {}),
  };
}

/** A run stays open for an hour after its start, for people running late. */
export function isPast(s: Pick<Session, "dateISO" | "timeMinutes">, now = moroccoNow()) {
  const date = (s.dateISO ?? "").slice(0, 10);
  return date < now.date || (date === now.date && (s.timeMinutes ?? 1439) + 60 < now.time);
}

export function toSummary(s: Row, names: Map<string, string>, viewer: string | null): RunSummary {
  const groups = groupsOf(s);
  const place = placer(s);
  const counts = Object.fromEntries(groups.map((g) => [g.id, 0]));
  for (const a of s.attendance) counts[place(a.groupId)]++;
  const mine = s.attendance.find((a) => a.userId === viewer);
  const shown = s.attendance.filter((a) => a.userId !== viewer).slice(0, 3);
  return {
    id: s.id,
    title: s.title,
    place: s.spot,
    meeting: s.meetingPoint ?? s.spot,
    city: s.city ?? "Casablanca",
    date: (s.dateISO ?? "").slice(0, 10),
    time: s.timeMinutes ?? 0,
    km: s.estimatedDistanceKm,
    kind: s.typeLabel,
    cover: COVERS.find((x) => x === s.cover) ?? null,
    program: programOf(s.program),
    groups,
    counts,
    total: s.attendance.length,
    host: { id: s.hostUserId, name: names.get(s.hostUserId) ?? GONE },
    club: s.club && { id: s.club.id, name: s.club.name },
    clubOnly: s.visibility === "members",
    cancelled: Boolean(s.cancelledAt),
    mine: mine ? { group: place(mine.groupId), bib: mine.bibNumber ?? 1 } : null,
    names: viewer ? shown.map((a) => names.get(a.userId) ?? GONE) : [],
  };
}

export async function summaries(where: Prisma.SessionWhereInput, viewer: string | null) {
  const now = moroccoNow();
  const rows = await prisma.session.findMany({
    where: { AND: [{ dateISO: { gte: now.date } }, where] },
    include,
    orderBy: [{ dateISO: "asc" }, { timeMinutes: "asc" }, { id: "asc" }],
    take: 200,
  });
  const live = rows.filter((r) => !isPast(r, now));
  const names = await namesOf(
    live.flatMap((r) => [r.hostUserId, ...r.attendance.slice(0, 4).map((a) => a.userId)]),
  );
  return live.map((r) => toSummary(r, names, viewer));
}

/** Loads a run the viewer may see. Club runs stay closed to everyone else. */
async function load(id: string, viewer: string | null) {
  const s = await prisma.session.findUnique({ where: { id }, include });
  if (!s) throw notFound("Sortie");
  const m =
    viewer && s.clubId
      ? await prisma.clubMembership.findUnique({
          where: { userId_clubId: { userId: viewer, clubId: s.clubId } },
        })
      : null;
  const member = m?.status === "approved";
  const host = viewer !== null && s.hostUserId === viewer;
  if (s.visibility === "members" && !member && !host) {
    throw new ApiError(
      403,
      "CLUB_ONLY",
      "Cette sortie est réservée aux membres d’un club. Demande une invitation à la personne qui t’a envoyé le lien.",
    );
  }
  const staff = member && m.role !== "member";
  return { s, member, staff, clubGroup: member ? groupFor(m, s.typeLabel, clubGroups(s.club?.groups)) : null, canManage: host || staff };
}

const answerOf = (status?: string): Answer =>
  status === "joined" ? "yes" : status === "left" || status === "declined" ? "no" : null;

async function detail(id: string, viewer: string | null): Promise<RunDetail> {
  const { s, canManage, staff, member, clubGroup } = await load(id, viewer);
  const mine =
    member && viewer
      ? await prisma.sessionAttendance.findUnique({ where: { sessionId_userId: { sessionId: id, userId: viewer } } })
      : null;
  const names = await namesOf([s.hostUserId, ...s.attendance.map((a) => a.userId)]);
  const base = toSummary(s, names, viewer);
  const place = placer(s);
  const usual = mine?.groupId ?? clubGroup ?? (viewer ? (await prisma.appUser.findUnique({ where: { id: viewer } }))?.paceGroup : null);
  return {
    ...base,
    canManage,
    staff,
    usual: place(usual),
    asks: member,
    answer: answerOf(mine?.status),
    past: isPast(s),
    runners: viewer
      ? s.attendance.map((a) => ({
          id: a.userId,
          name: names.get(a.userId) ?? GONE,
          group: place(a.groupId),
          bib: a.bibNumber ?? 1,
        }))
      : null,
  };
}

const text = z.string().trim().max(3000, "Garde un programme de 3000 caractères au plus.");
const km = z.number({ message: "Indique la distance." }).min(0.5, "Indique la distance.").max(300, "300 km au plus.");
const groupIds = z.array(z.string().min(1).max(3), { message: "Choisis au moins un groupe d’allure." });
const input = z.object({
  title: z.string().trim().min(1, "Donne un nom à ta sortie.").max(60, "Garde un nom de 60 caractères au plus."),
  place: z.string().trim().min(1, "Dis où vous courez.").max(60, "Ce lieu est trop long."),
  meeting: z.string().trim().max(120, "Ce point de rendez-vous est trop long."),
  city: z.enum(CITIES, { message: "Choisis une ville de la liste." }),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisis un jour.").refine(isRealDate, "Ce jour n’existe pas."),
  time: z.number({ message: "Choisis une heure de départ." }).int().min(0).max(1439),
  km: km,
  groups: groupIds.min(1, "Choisis au moins un groupe d’allure."),
  clubId: z.string().min(1).nullable(),
  kind: z.enum(KINDS, { message: "Choisis un type de séance." }).optional(),
  cover: z.enum(COVERS, { message: "Choisis une couverture de la liste." }).nullable().optional(),
  program: z
    .object({
      all: text.optional(),
      parts: z
        .array(z.object({ groups: groupIds.min(1, "Choisis les groupes de chaque programme."), km: km.optional(), text }))
        .max(12)
        .optional(),
      notes: text.optional(),
    })
    .optional(),
});

/** Drops empty parts, and groups that are not on this run. */
function programColumn(b: z.infer<typeof input>) {
  if (!b.program) return undefined;
  const parts = (b.program.parts ?? [])
    .map((p) => ({ ...p, groups: p.groups.filter((g) => b.groups.includes(g)) }))
    .filter((p) => p.groups.length && (p.text || p.km));
  const kept = programOf({ ...b.program, parts });
  return Object.keys(kept).length ? kept : Prisma.DbNull;
}

/** `defs` is what check() returns: the chosen groups, as they are named now. */
const columns = (b: z.infer<typeof input>, defs: GroupDef[]) => ({
  title: b.title,
  spot: b.place,
  meetingPoint: b.meeting || b.place,
  city: b.city,
  dateISO: b.date,
  timeMinutes: b.time,
  dateLabel: `${frDate(b.date)}, ${frTime(b.time)}`,
  estimatedDistanceKm: b.km,
  volume: `${b.km} km`,
  targetPace: defs.map((g) => g.id).join(", "),
  recommendedGroupId: nearest(null, defs, defs),
  paceGroups: defs,
  typeLabel: b.kind,
  cover: b.cover,
  program: programColumn(b),
  clubId: b.clubId,
  visibility: b.clubId ? ("members" as const) : ("public" as const),
});

async function check(b: z.infer<typeof input>, userId: string, before?: Row): Promise<GroupDef[]> {
  if (isPast({ dateISO: b.date, timeMinutes: b.time })) {
    throw new ApiError(400, "PAST", "Ce départ est déjà passé. Choisis un autre moment.");
  }
  if (b.clubId && b.clubId !== before?.clubId && !(await clubIdsOf(userId)).includes(b.clubId)) {
    throw forbidden("Rejoins ce club avant d’y proposer une sortie.");
  }
  const club = b.clubId ? await prisma.club.findUnique({ where: { id: b.clubId } }) : null;
  // A run keeps the groups it already has, even if the club has since removed one.
  const own = before && before.clubId === b.clubId ? groupsOf(before) : [];
  const now = clubGroups(club?.groups);
  const known = [...now, ...own.filter((g) => !now.some((x) => x.id === g.id))];
  if (b.groups.some((id) => !known.some((g) => g.id === id))) {
    throw new ApiError(400, "INVALID", "Ce groupe d’allure n’existe pas ici.");
  }
  return known.filter((g) => b.groups.includes(g.id));
}

export const listRuns: Handler = async (c) => {
  const viewer = await c.viewer();
  const clubs = await clubIdsOf(viewer);
  const city = c.query.get("city");
  const joined: Prisma.SessionWhereInput = viewer
    ? { OR: [{ hostUserId: viewer }, { attendance: { some: { userId: viewer, status: "joined" } } }] }
    : { id: "" };
  return summaries(
    {
      OR: [
        joined,
        { cancelledAt: null, clubId: { in: clubs } },
        {
          cancelledAt: null,
          visibility: "public",
          ...(city ? { OR: [{ city }, { city: null }] } : {}),
        },
      ],
      // A member who left a club no longer sees its closed runs.
      AND: { OR: [{ visibility: "public" }, { clubId: { in: clubs } }, { hostUserId: viewer ?? "" }] },
    },
    viewer,
  );
};

export const getRun: Handler = async (c) => detail(c.params[0], await c.viewer());

/** Gives the next free bib. Rows are locked so two people never share one. */
async function pin(tx: Prisma.TransactionClient, sessionId: string, userId: string, group: string) {
  const [run] = await tx.$queryRaw<Pick<Session, "cancelledAt" | "dateISO" | "timeMinutes" | "paceGroups">[]>`
    SELECT "cancelledAt", "dateISO", "timeMinutes", "paceGroups" FROM sessions WHERE id = ${sessionId} FOR UPDATE`;
  if (!run) throw notFound("Sortie");
  if (run.cancelledAt) throw new ApiError(409, "CANCELLED", "Cette sortie est annulée.");
  if (isPast(run)) throw new ApiError(409, "PAST", "Cette sortie est déjà partie.");
  if (!idsOf(run).includes(group)) {
    throw new ApiError(400, "INVALID", "Ce groupe d’allure n’existe plus sur cette sortie.");
  }
  const key = { sessionId_userId: { sessionId, userId } };
  const before = await tx.sessionAttendance.findUnique({ where: key });
  const max = await tx.sessionAttendance.aggregate({ where: { sessionId }, _max: { bibNumber: true } });
  const bibNumber = before?.bibNumber ?? (max._max.bibNumber ?? 0) + 1;
  await tx.sessionAttendance.upsert({
    where: key,
    create: { sessionId, userId, groupId: group, status: "joined", bibNumber },
    update: { groupId: group, status: "joined", bibNumber },
  });
}

export const createRun: Handler = async (c) => {
  const userId = await c.user();
  const b = await c.body(input);
  const defs = await check(b, userId);
  await activeUser(userId);
  const me = await prisma.appUser.findUnique({ where: { id: userId } });
  const m = b.clubId
    ? await prisma.clubMembership.findUnique({
        where: { userId_clubId: { userId, clubId: b.clubId } },
        include: { club: { select: { groups: true } } },
      })
    : null;
  const group = placer({ paceGroups: defs, club: m?.club })(
    (m && groupFor(m, b.kind ?? "Footing", clubGroups(m.club.groups))) ?? me?.paceGroup,
  );
  const id = await prisma.$transaction(async (tx) => {
    const made = await tx.session.create({
      data: { ...columns(b, defs), typeLabel: b.kind ?? "Footing", hostUserId: userId, isCustom: true },
    });
    await pin(tx, made.id, userId, group);
    return made.id;
  });
  return detail(id, userId);
};

async function activeUser(userId: string) {
  if (!(await prisma.appUser.count({ where: { id: userId } }))) {
    throw new ApiError(401, "UNAUTHORIZED", "Connecte-toi pour continuer.");
  }
}

/** Write to everyone who joined, except the person who made the change. */
async function tell(
  rows: { session: Session; to: string[] }[],
  actor: string,
  origin: string,
  subject: (s: Session) => string,
  body: (s: Session) => string,
) {
  const ids = rows.flatMap((r) => r.to).filter((id) => id !== actor);
  const users = await prisma.appUser.findMany({ where: { id: { in: ids } } });
  const byId = new Map(users.map((u) => [u.id, u]));
  const mails = rows.flatMap(({ session, to }) =>
    to.flatMap((id) => {
      const u = id === actor ? undefined : byId.get(id);
      return u
        ? [
            {
              to: u.email,
              subject: subject(session),
              text: `Salut ${u.displayName ?? ""},\n\n${body(session)}\n\n${origin}/s/${session.id}\n\ngrpd`,
            },
          ]
        : [];
    }),
  );
  return { notified: mails.length, sent: await sendMails(mails) };
}

const line = (s: Session) =>
  `${s.title}\n${frDate((s.dateISO ?? "").slice(0, 10))} à ${frTime(s.timeMinutes ?? 0)}\n${s.meetingPoint}, ${s.spot}\n${s.estimatedDistanceKm} km`;

export const patchRun: Handler = async (c) => {
  const userId = await c.user();
  const { s, canManage } = await load(c.params[0], userId);
  if (!canManage) throw forbidden("Seule la personne qui organise peut modifier la sortie.");
  if (s.cancelledAt) throw new ApiError(409, "CANCELLED", "Cette sortie est annulée.");
  if (isPast(s)) throw new ApiError(409, "PAST", "Cette sortie est déjà partie.");
  const b = await c.body(input);
  const defs = await check(b, userId, s);
  const data = columns(b, defs);
  const place = placer({ paceGroups: defs, club: b.clubId === s.clubId ? s.club : null });
  const after = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${s.id} FOR UPDATE`;
    const next = await tx.session.updateMany({ where: { id: s.id, cancelledAt: null }, data });
    if (!next.count) throw new ApiError(409, "CANCELLED", "Cette sortie est annulée.");
    const joined = await tx.sessionAttendance.findMany({ where: { sessionId: s.id, status: "joined" } });
    for (const a of joined) {
      const g = place(a.groupId);
      if (g !== a.groupId) {
        await tx.sessionAttendance.update({ where: { id: a.id }, data: { groupId: g } });
      }
    }
    // Closing a public run to a club drops people who are not in it.
    if (b.clubId && b.clubId !== s.clubId) {
      const members = await tx.clubMembership.findMany({ where: { clubId: b.clubId, status: "approved" } });
      await tx.sessionAttendance.updateMany({
        where: { sessionId: s.id, status: "joined", userId: { notIn: [s.hostUserId, ...members.map((m) => m.userId)] } },
        data: { status: "left" },
      });
    }
    return tx.session.findUniqueOrThrow({ where: { id: s.id } });
  });
  const moved = (["dateISO", "timeMinutes", "spot", "meetingPoint", "estimatedDistanceKm"] as const).some(
    (k) => after[k] !== s[k],
  );
  const told = moved
    ? await tell(
        [{ session: after, to: s.attendance.map((a) => a.userId) }],
        userId,
        c.origin,
        (x) => `Changement : ${x.title}`,
        (x) => `La sortie a changé. Voici les nouvelles infos :\n\n${line(x)}`,
      )
    : { notified: 0, sent: true };
  return { run: await detail(s.id, userId), ...told };
};

/** Cancels matching upcoming runs and writes to the people who joined. */
export async function cancelRuns(where: Prisma.SessionWhereInput, actor: string, origin: string) {
  const rows = await prisma.session.findMany({
    where: { AND: [{ cancelledAt: null, dateISO: { gte: moroccoNow().date } }, where] },
    include,
  });
  const live: Row[] = [];
  for (const r of rows.filter((x) => !isPast(x))) {
    const done = await prisma.session.updateMany({
      where: { id: r.id, cancelledAt: null },
      data: { cancelledAt: new Date() },
    });
    if (done.count) live.push(r);
  }
  return tell(
    live.map((s) => ({ session: s, to: s.attendance.map((a) => a.userId) })),
    actor,
    origin,
    (s) => `Annulée : ${s.title}`,
    (s) => `Cette sortie est annulée :\n\n${line(s)}`,
  );
}

export const cancelRun: Handler = async (c) => {
  const userId = await c.user();
  const { s, canManage } = await load(c.params[0], userId);
  if (!canManage) throw forbidden("Seule la personne qui organise peut annuler la sortie.");
  if (isPast(s)) throw new ApiError(409, "PAST", "Cette sortie est déjà partie.");
  const told = await cancelRuns({ id: s.id }, userId, c.origin);
  return { run: await detail(s.id, userId), ...told };
};

export const joinRun: Handler = async (c) => {
  const userId = await c.user();
  await activeUser(userId);
  const { s } = await load(c.params[0], userId);
  const b = await c.body(z.object({ group: z.string({ message: "Choisis ton allure." }).max(3) }));
  await prisma.$transaction((tx) => pin(tx, s.id, userId, b.group));
  return detail(s.id, userId);
};

export const leaveRun: Handler = async (c) => {
  const userId = await c.user();
  const { s, member } = await load(c.params[0], userId);
  if (isPast(s)) throw new ApiError(409, "PAST", "Cette sortie est déjà partie.");
  // A club member can also say no without having joined first.
  if (member) {
    await prisma.sessionAttendance.upsert({
      where: { sessionId_userId: { sessionId: s.id, userId } },
      create: { sessionId: s.id, userId, status: "left" },
      update: { status: "left" },
    });
    return detail(s.id, userId);
  }
  await prisma.sessionAttendance.updateMany({
    where: { sessionId: s.id, userId, status: "joined" },
    data: { status: "left" },
  });
  return detail(s.id, userId);
};

/** Everyone in the club, plus whoever joined or came without being in it. */
export async function roster(id: string, viewer: string) {
  const { s, staff } = await load(id, viewer);
  if (!staff || !s.clubId) throw forbidden("Seuls les coachs du club voient les réponses et font l’appel.");
  const [members, rows] = await Promise.all([
    prisma.clubMembership.findMany({ where: { clubId: s.clubId, status: "approved" } }),
    prisma.sessionAttendance.findMany({ where: { sessionId: id } }),
  ]);
  const row = new Map(rows.map((r) => [r.userId, r]));
  const member = new Map(members.map((m) => [m.userId, m]));
  const ids = new Set([
    ...member.keys(),
    ...rows.filter((r) => r.status === "joined" || r.present).map((r) => r.userId),
  ]);
  return { s, row, member, ids, open: !s.cancelledAt && (s.dateISO ?? "").slice(0, 10) <= moroccoNow().date };
}

export async function rollOf(id: string, viewer: string): Promise<Roll> {
  const { s, row, member, ids, open } = await roster(id, viewer);
  const names = await namesOf([...ids]);
  const known = clubGroups(s.club?.groups);
  const place = placer(s);
  return {
    id,
    title: s.title,
    date: (s.dateISO ?? "").slice(0, 10),
    time: s.timeMinutes ?? 0,
    kind: s.typeLabel,
    groups: groupsOf(s),
    open,
    taken: Boolean(s.rollAt),
    people: [...ids]
      .map((userId) => {
        const r = row.get(userId);
        const m = member.get(userId);
        const group = r?.groupId ?? (m ? groupFor(m, s.typeLabel, known) : null);
        return {
          id: userId,
          name: names.get(userId) ?? GONE,
          group: group && place(group),
          answer: answerOf(r?.status),
          present: r?.present ?? null,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, "fr")),
  };
}

export const getRoll: Handler = async (c) => rollOf(c.params[0], await c.user());

/** Saves the whole roll call: who is in the list came, everyone else didn't. */
export const takeRoll: Handler = async (c) => {
  const userId = await c.user();
  const { s, ids, open } = await roster(c.params[0], userId);
  if (s.cancelledAt) throw new ApiError(409, "CANCELLED", "Cette sortie est annulée.");
  if (!open) throw new ApiError(409, "TOO_EARLY", "L’appel ouvre le jour de la sortie.");
  const b = await c.body(z.object({ present: z.array(z.string()).max(2000) }));
  const here = b.present.filter((id) => ids.has(id));
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${s.id} FOR UPDATE`;
    await tx.sessionAttendance.createMany({
      data: [...ids].map((id) => ({ sessionId: s.id, userId: id })),
      skipDuplicates: true,
    });
    const where = { sessionId: s.id, userId: { in: [...ids] } };
    await tx.sessionAttendance.updateMany({ where, data: { present: false } });
    await tx.sessionAttendance.updateMany({ where: { sessionId: s.id, userId: { in: here } }, data: { present: true } });
    await tx.session.update({ where: { id: s.id }, data: { rollAt: new Date() } });
  });
  return rollOf(s.id, userId);
};
