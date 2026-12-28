import { randomInt } from "node:crypto";

import type { Prisma } from "@prisma/client";
import { z } from "zod";

import { addDays, moroccoNow } from "../../shared/time";
import { type Attendance, CITIES, type ClubDetail, type ClubSummary } from "../../shared/types";
import { ApiError, forbidden, notFound, type Ctx, type Handler } from "../http";
import { prisma } from "../prisma";
import { limit } from "../rateLimit";
import { cancelRuns, clubGroups, namesOf, summaries } from "./runs";

const clubName = z
  .string({ required_error: "Donne un nom au club." })
  .trim()
  .min(2, "Donne un nom au club.")
  .max(40, "Garde un nom de 40 caractères au plus.");
const city = z.enum(CITIES, { message: "Choisis une ville de la liste." });
const groups = z
  .array(
    z.object({
      id: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[\p{L}\d]{1,3}$/u, "Donne à chaque groupe un sigle de 1 à 3 lettres ou chiffres."),
      name: z.string().trim().max(20, "Garde un nom de groupe de 20 caractères au plus."),
      pace: z.string().trim().max(20, "Garde une allure de 20 caractères au plus."),
    }),
  )
  .min(1, "Garde au moins un groupe.")
  .max(10, "10 groupes au plus.")
  .refine((l) => new Set(l.map((g) => g.id)).size === l.length, "Deux groupes ont le même sigle.");
const noGroup = () => new ApiError(400, "INVALID", "Ce groupe n’existe pas dans le club.");

const include = {
  _count: { select: { memberships: { where: { status: "approved" } } } },
  memberships: true,
} satisfies Prisma.ClubInclude;
type Row = Prisma.ClubGetPayload<{ include: typeof include }>;

const toSummary = (c: Row, viewer: string | null): ClubSummary => {
  const m = c.memberships.find((x) => x.userId === viewer);
  const status = m?.status === "approved" || m?.status === "pending" ? m.status : null;
  return {
    id: c.id,
    name: c.name,
    city: c.city ?? "Casablanca",
    members: c._count.memberships,
    status,
    role: status === "approved" ? m!.role : null,
    groups: clubGroups(c.groups),
  };
};

async function load(id: string) {
  const club = await prisma.club.findUnique({ where: { id }, include });
  if (!club) throw notFound("Club");
  return club;
}

const canRun = (club: Row, userId: string) =>
  club.memberships.some((m) => m.userId === userId && m.status === "approved" && m.role !== "member");

async function managed(c: Ctx) {
  const userId = await c.user();
  const club = await load(c.params[0]);
  if (!canRun(club, userId)) throw forbidden("Seuls les responsables du club peuvent faire ça.");
  return { club, userId };
}

async function detail(id: string, viewer: string | null): Promise<ClubDetail> {
  const club = await load(id);
  const base = toSummary(club, viewer);
  const inside = base.status === "approved";
  const boss = inside && base.role !== "member";
  const shown = inside
    ? club.memberships.filter((m) => m.status === "approved" || (boss && m.status === "pending"))
    : [];
  const names = await namesOf(shown.map((m) => m.userId));
  const person = (m: (typeof shown)[number]) => ({
    id: m.userId,
    name: names.get(m.userId) ?? m.displayName ?? "Coureur",
    role: m.role,
    group: m.homeGroupId,
  });
  const order = { admin: 0, coach: 1, member: 2 };
  return {
    ...base,
    people: shown
      .filter((m) => m.status === "approved")
      .map(person)
      .sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name, "fr")),
    requests: shown.filter((m) => m.status === "pending").map(person),
    runs: await summaries(
      { clubId: id, cancelledAt: null, ...(inside ? {} : { visibility: "public" }) },
      viewer,
    ),
  };
}

/** Every change to a club's members goes through this lock. */
const locked = <T>(clubId: string, fn: (tx: Prisma.TransactionClient) => Promise<T>) =>
  prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM clubs WHERE id = ${clubId} FOR UPDATE`;
    return fn(tx);
  });

/**
 * Takes someone out of a club and off its upcoming club-only runs. The last
 * admin can't leave a club that still has people, unless `handOver` is set
 * (account deletion): then the longest-standing member takes over.
 */
export async function removeFromClub(
  clubId: string,
  userId: string,
  opt: { handOver?: boolean; origin: string },
) {
  const empty = await locked(clubId, async (tx) => {
    const all = await tx.clubMembership.findMany({
      where: { clubId, status: "approved" },
      orderBy: { createdAt: "asc" },
    });
    const others = all.filter((m) => m.userId !== userId);
    const leaving = all.find((m) => m.userId === userId);
    if (leaving?.role === "admin" && others.length && !others.some((m) => m.role === "admin")) {
      if (!opt.handOver) {
        throw new ApiError(409, "LAST_ADMIN", "Nomme d’abord un autre responsable, puis quitte le club.");
      }
      const next = others.find((m) => m.role === "coach") ?? others[0];
      await tx.clubMembership.update({ where: { id: next.id }, data: { role: "admin" } });
    }
    await tx.clubMembership.deleteMany({ where: { clubId, userId } });
    await tx.sessionAttendance.updateMany({
      where: {
        userId,
        status: "joined",
        session: { clubId, visibility: "members", hostUserId: { not: userId } },
      },
      data: { status: "left" },
    });
    return Boolean(leaving) && !others.length;
  });
  if (empty) {
    await cancelRuns({ clubId }, userId, opt.origin);
    await prisma.club.deleteMany({ where: { id: clubId, memberships: { none: { status: "approved" } } } });
  }
}

export const listClubs: Handler = async (c) => {
  const userId = await c.user();
  const q = (c.query.get("q") ?? "").trim().slice(0, 40);
  const [mine, found] = await Promise.all([
    prisma.club.findMany({
      where: { memberships: { some: { userId, status: { in: ["approved", "pending"] } } } },
      include,
      orderBy: { createdAt: "asc" },
    }),
    prisma.club.findMany({
      where: {
        visibility: "public",
        memberships: { none: { userId, status: { in: ["approved", "pending"] } } },
        ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
      },
      include,
      orderBy: { memberships: { _count: "desc" } },
      take: 20,
    }),
  ]);
  return {
    mine: mine.map((x) => toSummary(x, userId)),
    others: found.map((x) => toSummary(x, userId)),
  };
};

export const createClub: Handler = async (c) => {
  const userId = await c.user();
  const b = await c.body(z.object({ name: clubName, city }));
  await limit(`club:${userId}`, 10, 60);
  const base =
    b.name
      .normalize("NFD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-") || "club";
  const club = await prisma.club.create({
    data: {
      name: b.name,
      city: b.city,
      slug: `${base}-${code(5).toLowerCase()}`,
      createdById: userId,
      memberships: { create: { userId, role: "admin", status: "approved" } },
    },
  });
  return detail(club.id, userId);
};

export const getClub: Handler = async (c) => detail(c.params[0], await c.user());

export const patchClub: Handler = async (c) => {
  const { club, userId } = await managed(c);
  const b = await c.body(
    z.object({
      name: clubName.optional(),
      city: city.optional(),
      groups: groups.optional(),
    }),
  );
  await locked(club.id, async (tx) => {
    await tx.club.update({ where: { id: club.id }, data: b });
    // People in a group that is gone have none until they get a new one.
    if (b.groups) {
      await tx.clubMembership.updateMany({
        where: { clubId: club.id, homeGroupId: { notIn: b.groups.map((g) => g.id) } },
        data: { homeGroupId: null },
      });
    }
  });
  return detail(club.id, userId);
};

export const requestClub: Handler = async (c) => {
  const userId = await c.user();
  const club = await load(c.params[0]);
  if (club.visibility !== "public") throw forbidden("Ce club se rejoint sur invitation.");
  await locked(club.id, async (tx) => {
    const key = { userId_clubId: { userId, clubId: club.id } };
    const m = await tx.clubMembership.findUnique({ where: key });
    if (m?.status === "banned") throw forbidden("Ce club n’accepte pas ta demande.");
    if (!m) await tx.clubMembership.create({ data: { userId, clubId: club.id, status: "pending" } });
    else if (m.status === "rejected")
      await tx.clubMembership.update({ where: key, data: { status: "pending" } });
  });
  return detail(club.id, userId);
};

export const leaveClub: Handler = async (c) => {
  const userId = await c.user();
  const club = await load(c.params[0]);
  await removeFromClub(club.id, userId, { origin: c.origin });
  return {};
};

/** A member picks their own group once. After that, only a coach moves them. */
export const chooseGroup: Handler = async (c) => {
  const userId = await c.user();
  const club = await load(c.params[0]);
  const { group } = await c.body(z.object({ group: z.string({ message: "Choisis ton groupe." }) }));
  if (!clubGroups(club.groups).some((g) => g.id === group)) throw noGroup();
  const done = await prisma.clubMembership.updateMany({
    where: { clubId: club.id, userId, status: "approved", homeGroupId: null },
    data: { homeGroupId: group },
  });
  if (!done.count) throw forbidden("Ton groupe est déjà choisi. Demande à ton coach pour en changer.");
  return detail(club.id, userId);
};

/** POST /clubs/:id/members/:userId — accept, refuse, remove, change role, put in a group */
export const manageMember: Handler = async (c) => {
  const { club, userId } = await managed(c);
  const target = c.params[1];
  const { action, group } = await c.body(
    z.object({
      action: z.enum(["accept", "refuse", "remove", "promote", "coach", "demote", "group"]),
      group: z.string().nullable().optional(),
    }),
  );
  const myRole = club.memberships.find((m) => m.userId === userId)!.role;
  if (action === "remove") {
    const t = club.memberships.find((m) => m.userId === target && m.status === "approved");
    if (!t) throw notFound("Membre");
    if (target === userId) throw new ApiError(400, "INVALID", "Utilise « Quitter le club ».");
    if (t.role !== "member" && myRole !== "admin") throw forbidden();
    await removeFromClub(club.id, target, { origin: c.origin });
    return detail(club.id, userId);
  }
  await locked(club.id, async (tx) => {
    const key = { userId_clubId: { userId: target, clubId: club.id } };
    const m = await tx.clubMembership.findUnique({ where: key });
    if (action === "accept" || action === "refuse") {
      if (m?.status !== "pending") throw new ApiError(409, "GONE", "Cette demande a déjà été traitée.");
      if (action === "refuse") await tx.clubMembership.delete({ where: key });
      else await tx.clubMembership.update({ where: key, data: { status: "approved", role: "member" } });
      return;
    }
    if (action === "group") {
      if (m?.status !== "approved") throw notFound("Membre");
      const { groups: now } = await tx.club.findUniqueOrThrow({ where: { id: club.id } });
      if (group && !clubGroups(now).some((g) => g.id === group)) throw noGroup();
      await tx.clubMembership.update({ where: key, data: { homeGroupId: group ?? null } });
      return;
    }
    if (myRole !== "admin") throw forbidden();
    if (m?.status !== "approved") throw notFound("Membre");
    if (action !== "promote" && m.role === "admin") {
      const admins = await tx.clubMembership.count({
        where: { clubId: club.id, status: "approved", role: "admin" },
      });
      if (admins < 2) throw new ApiError(409, "LAST_ADMIN", "Le club a besoin d’au moins un responsable.");
    }
    await tx.clubMembership.update({
      where: key,
      data: { role: action === "promote" ? "admin" : action === "coach" ? "coach" : "member" },
    });
  });
  return detail(club.id, userId);
};

// No 0/O or 1/I/L, so a code can be read aloud.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const code = (n: number) => Array.from({ length: n }, () => LETTERS[randomInt(LETTERS.length)]).join("");

/** The club's invite link. `renew` replaces it, so the old one stops working. */
export const inviteToClub: Handler = async (c) => {
  const { club } = await managed(c);
  const { renew } = await c.body(z.object({ renew: z.boolean().optional() }));
  return locked(club.id, async (tx) => {
    const now = await tx.clubInvite.findFirst({
      where: { clubId: club.id, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      orderBy: { createdAt: "desc" },
    });
    if (now && !renew) return { code: now.code };
    await tx.clubInvite.deleteMany({ where: { clubId: club.id } });
    const made = await tx.clubInvite.create({ data: { clubId: club.id, code: code(10) } });
    return { code: made.code };
  });
};

async function invited(c: Ctx) {
  await limit(`invite:${c.ip}`, 120, 15);
  const inv = await prisma.clubInvite.findUnique({ where: { code: c.params[0] } });
  if (!inv || (inv.expiresAt && inv.expiresAt <= new Date())) {
    throw new ApiError(404, "BAD_INVITE", "Cette invitation ne marche plus. Demande un nouveau lien.");
  }
  return inv;
}

export const getInvite: Handler = async (c) => {
  const inv = await invited(c);
  return toSummary(await load(inv.clubId), await c.viewer());
};

export const acceptInvite: Handler = async (c) => {
  const userId = await c.user();
  const inv = await invited(c);
  await locked(inv.clubId, async (tx) => {
    const key = { userId_clubId: { userId, clubId: inv.clubId } };
    const m = await tx.clubMembership.findUnique({ where: key });
    if (m?.status === "banned") throw forbidden("Ce club n’accepte pas ta demande.");
    if (!m) {
      await tx.clubMembership.create({
        data: { userId, clubId: inv.clubId, status: "approved", role: "member" },
      });
    } else if (m.status !== "approved") {
      await tx.clubMembership.update({ where: key, data: { status: "approved", role: "member" } });
    }
  });
  return detail(inv.clubId, userId);
};

/** Absent, but had said so */
const excused = (a: { present: boolean | null; status: string }) => !a.present && (a.status === "left" || a.status === "declined");

/** Who came this season, from 1 September. Only runs with a roll call count. */
export const getAttendance: Handler = async (c): Promise<Attendance> => {
  const { club } = await managed(c);
  const today = moroccoNow().date;
  const year = Number(today.slice(0, 4)) - (today.slice(5) < "09-01" ? 1 : 0);
  const runs = await prisma.session.findMany({
    where: { clubId: club.id, cancelledAt: null, dateISO: { gte: `${year}-09-01`, lt: addDays(today, 1) } },
    include: { attendance: { where: { present: { not: null } }, select: { userId: true, present: true, status: true } } },
    orderBy: [{ dateISO: "desc" }, { timeMinutes: "desc" }],
  });
  const members = club.memberships.filter((m) => m.status === "approved");
  const names = await namesOf(members.map((m) => m.userId));
  const came = new Map(members.map((m) => [m.userId, { present: 0, excused: 0, total: 0 }]));
  for (const a of runs.flatMap((r) => r.attendance)) {
    const x = came.get(a.userId);
    if (!x) continue;
    x.total++;
    if (a.present) x.present++;
    else if (excused(a)) x.excused++;
  }
  return {
    name: club.name,
    runs: runs.map((r) => ({
      id: r.id,
      title: r.title,
      date: (r.dateISO ?? "").slice(0, 10),
      time: r.timeMinutes ?? 0,
      taken: Boolean(r.rollAt),
      present: r.attendance.filter((a) => a.present).length,
      excused: r.attendance.filter(excused).length,
      total: r.attendance.length,
    })),
    people: members
      .map((m) => ({
        id: m.userId,
        name: names.get(m.userId) ?? m.displayName ?? "Coureur",
        group: m.homeGroupId,
        ...came.get(m.userId)!,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "fr")),
  };
};
