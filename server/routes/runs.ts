import type { Prisma, Session, SessionAttendance } from "@prisma/client";
import { z } from "zod";

import {
  CITIES,
  GROUPS,
  type Group,
  type RunDetail,
  type RunSummary,
} from "../../shared/types";
import { sendMails } from "../email";
import { ApiError, forbidden, notFound, type Handler } from "../http";
import { prisma } from "../prisma";
import { frDate, frTime, isRealDate, moroccoNow } from "../../shared/time";

type Row = Session & {
  attendance: SessionAttendance[];
  club: { id: string; name: string } | null;
};
const include = {
  attendance: { where: { status: "joined" }, orderBy: [{ bibNumber: "asc" }, { createdAt: "asc" }] },
  club: { select: { id: true, name: true } },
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

const asGroup = (v: unknown): Group | null =>
  (GROUPS as readonly unknown[]).includes(v) ? (v as Group) : null;

/** Older rows hold objects ({id:"A",…}); new ones hold plain letters. */
export function groupsOf(s: Pick<Session, "paceGroups">): Group[] {
  const raw = Array.isArray(s.paceGroups) ? s.paceGroups : [];
  const ids = raw.map((g) => asGroup(g && typeof g === "object" ? (g as { id?: unknown }).id : g));
  const found = GROUPS.filter((g) => ids.includes(g));
  return found.length ? found : [...GROUPS];
}

const nearest = (g: Group | null, groups: Group[]): Group => {
  const at = GROUPS.indexOf(g ?? "C");
  return [...groups].sort(
    (a, b) => Math.abs(GROUPS.indexOf(a) - at) - Math.abs(GROUPS.indexOf(b) - at),
  )[0];
};

/** A run stays open for an hour after its start, for people running late. */
export function isPast(s: Pick<Session, "dateISO" | "timeMinutes">, now = moroccoNow()) {
  const date = (s.dateISO ?? "").slice(0, 10);
  return date < now.date || (date === now.date && (s.timeMinutes ?? 1439) + 60 < now.time);
}

export function toSummary(s: Row, names: Map<string, string>, viewer: string | null): RunSummary {
  const groups = groupsOf(s);
  const counts = { A: 0, B: 0, C: 0, D: 0 };
  for (const a of s.attendance) counts[nearest(asGroup(a.groupId), groups)]++;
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
    groups,
    counts,
    total: s.attendance.length,
    host: { id: s.hostUserId, name: names.get(s.hostUserId) ?? GONE },
    club: s.club,
    clubOnly: s.visibility === "members",
    cancelled: Boolean(s.cancelledAt),
    mine: mine ? { group: nearest(asGroup(mine.groupId), groups), bib: mine.bibNumber ?? 1 } : null,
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
  return { s, canManage: host || (member && m.role !== "member") };
}

async function detail(id: string, viewer: string | null): Promise<RunDetail> {
  const { s, canManage } = await load(id, viewer);
  const names = await namesOf([s.hostUserId, ...s.attendance.map((a) => a.userId)]);
  const base = toSummary(s, names, viewer);
  return {
    ...base,
    canManage,
    past: isPast(s),
    runners: viewer
      ? s.attendance.map((a) => ({
          id: a.userId,
          name: names.get(a.userId) ?? GONE,
          group: nearest(asGroup(a.groupId), base.groups),
          bib: a.bibNumber ?? 1,
        }))
      : null,
  };
}

const input = z.object({
  title: z.string().trim().min(1, "Donne un nom à ta sortie.").max(60, "Garde un nom de 60 caractères au plus."),
  place: z.string().trim().min(1, "Dis où vous courez.").max(60, "Ce lieu est trop long."),
  meeting: z.string().trim().max(120, "Ce point de rendez-vous est trop long."),
  city: z.enum(CITIES, { message: "Choisis une ville de la liste." }),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisis un jour.").refine(isRealDate, "Ce jour n’existe pas."),
  time: z.number({ message: "Choisis une heure de départ." }).int().min(0).max(1439),
  km: z.number({ message: "Indique la distance." }).min(1, "Indique la distance.").max(100, "100 km au plus."),
  groups: z.array(z.enum(GROUPS), { message: "Choisis au moins un groupe d’allure." }).min(1, "Choisis au moins un groupe d’allure."),
  clubId: z.string().min(1).nullable(),
});

const columns = (b: z.infer<typeof input>) => ({
  title: b.title,
  spot: b.place,
  meetingPoint: b.meeting || b.place,
  city: b.city,
  dateISO: b.date,
  timeMinutes: b.time,
  dateLabel: `${frDate(b.date)}, ${frTime(b.time)}`,
  estimatedDistanceKm: b.km,
  volume: `${b.km} km`,
  targetPace: b.groups.join(", "),
  recommendedGroupId: nearest("C", b.groups),
  paceGroups: GROUPS.filter((g) => b.groups.includes(g)),
  clubId: b.clubId,
  visibility: b.clubId ? ("members" as const) : ("public" as const),
});

async function check(b: z.infer<typeof input>, userId: string, previousClub?: string | null) {
  if (isPast({ dateISO: b.date, timeMinutes: b.time })) {
    throw new ApiError(400, "PAST", "Ce départ est déjà passé. Choisis un autre moment.");
  }
  if (b.clubId && b.clubId !== previousClub && !(await clubIdsOf(userId)).includes(b.clubId)) {
    throw forbidden("Rejoins ce club avant d’y proposer une sortie.");
  }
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
async function pin(tx: Prisma.TransactionClient, sessionId: string, userId: string, group: Group) {
  const [run] = await tx.$queryRaw<Pick<Session, "cancelledAt" | "dateISO" | "timeMinutes" | "paceGroups">[]>`
    SELECT "cancelledAt", "dateISO", "timeMinutes", "paceGroups" FROM sessions WHERE id = ${sessionId} FOR UPDATE`;
  if (!run) throw notFound("Sortie");
  if (run.cancelledAt) throw new ApiError(409, "CANCELLED", "Cette sortie est annulée.");
  if (isPast(run)) throw new ApiError(409, "PAST", "Cette sortie est déjà partie.");
  if (!groupsOf(run).includes(group)) {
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
  await check(b, userId);
  await activeUser(userId);
  const me = await prisma.appUser.findUnique({ where: { id: userId } });
  const id = await prisma.$transaction(async (tx) => {
    const s = await tx.session.create({
      data: { ...columns(b), typeLabel: "Footing", hostUserId: userId, isCustom: true },
    });
    await pin(tx, s.id, userId, nearest(asGroup(me?.paceGroup), b.groups));
    return s.id;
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
  await check(b, userId, s.clubId);
  const data = columns(b);
  const after = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${s.id} FOR UPDATE`;
    const next = await tx.session.updateMany({ where: { id: s.id, cancelledAt: null }, data });
    if (!next.count) throw new ApiError(409, "CANCELLED", "Cette sortie est annulée.");
    const joined = await tx.sessionAttendance.findMany({ where: { sessionId: s.id, status: "joined" } });
    for (const a of joined) {
      const g = asGroup(a.groupId);
      if (!g || !b.groups.includes(g)) {
        await tx.sessionAttendance.update({ where: { id: a.id }, data: { groupId: nearest(g, b.groups) } });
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
  const b = await c.body(z.object({ group: z.enum(GROUPS, { message: "Choisis ton allure." }) }));
  await prisma.$transaction((tx) => pin(tx, s.id, userId, b.group));
  return detail(s.id, userId);
};

export const leaveRun: Handler = async (c) => {
  const userId = await c.user();
  const { s } = await load(c.params[0], userId);
  if (isPast(s)) throw new ApiError(409, "PAST", "Cette sortie est déjà partie.");
  await prisma.sessionAttendance.updateMany({
    where: { sessionId: s.id, userId, status: "joined" },
    data: { status: "left" },
  });
  return detail(s.id, userId);
};
