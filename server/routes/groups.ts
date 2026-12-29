import { Prisma } from "@prisma/client";
import { z } from "zod";

import { moroccoNow } from "../../shared/time";
import { KINDS } from "../../shared/types";
import { ApiError, forbidden, type Handler } from "../http";
import { prisma } from "../prisma";
import { clubDetail, loadClub, locked, managed } from "./clubs";
import { clubGroups, groupFor, kindGroupsOf, placer, rollOf, roster } from "./runs";

const noGroup = () => new ApiError(400, "INVALID", "Ce groupe n’existe pas ici.");
const users = z.array(z.string()).min(1, "Choisis au moins une personne.").max(1000);

/** Ids by value */
function gather(pairs: [value: string, id: string][]) {
  const out = new Map<string, string[]>();
  for (const [value, id] of pairs) out.set(value, [...(out.get(value) ?? []), id]);
  return out;
}

/**
 * Sets the group people start in, for every session or for one kind only.
 * Coming sessions follow, except where someone was already placed elsewhere.
 */
async function setDefault(tx: Prisma.TransactionClient, clubId: string, ids: string[], group: string | null, kind?: string) {
  const members = await tx.clubMembership.findMany({ where: { clubId, status: "approved", userId: { in: ids } } });
  const club = await tx.club.findUniqueOrThrow({ where: { id: clubId }, select: { groups: true } });
  const known = clubGroups(club.groups);
  if (group && !known.some((g) => g.id === group)) throw noGroup();
  const next = members.map((m) => {
    if (!kind) return { ...m, homeGroupId: group };
    const { [kind]: _, ...rest } = kindGroupsOf(m, known);
    return { ...m, kindGroups: group && group !== m.homeGroupId ? { ...rest, [kind]: group } : rest };
  });
  if (!kind) {
    await tx.clubMembership.updateMany({ where: { id: { in: members.map((m) => m.id) } }, data: { homeGroupId: group } });
  } else {
    // Most people end up with the same value, so this is a few writes even for a big club.
    for (const [value, ids] of gather(next.map((m) => [JSON.stringify(m.kindGroups), m.id]))) {
      await tx.clubMembership.updateMany({
        where: { id: { in: ids } },
        data: { kindGroups: value === "{}" ? Prisma.DbNull : JSON.parse(value) },
      });
    }
  }
  const runs = await tx.session.findMany({
    where: { clubId, cancelledAt: null, dateISO: { gte: moroccoNow().date }, ...(kind ? { typeLabel: kind } : {}) },
    include: { attendance: { where: { userId: { in: members.map((m) => m.userId) }, groupId: { not: null } } } },
  });
  const moves: [string, string][] = [];
  for (const r of runs) {
    const place = placer({ paceGroups: r.paceGroups, club });
    for (const a of r.attendance) {
      const i = members.findIndex((m) => m.userId === a.userId);
      const was = groupFor(members[i], r.typeLabel, known);
      const now = groupFor(next[i], r.typeLabel, known);
      if (now && now !== was && (!was || place(was) === a.groupId)) {
        moves.push([place(now), a.id]);
      }
    }
  }
  for (const [groupId, ids] of gather(moves)) {
    await tx.sessionAttendance.updateMany({ where: { id: { in: ids } }, data: { groupId } });
  }
}

/** POST /clubs/:id/groups — a coach moves one or many people */
export const placeMembers: Handler = async (c) => {
  const { club, userId } = await managed(c);
  const b = await c.body(z.object({ users, group: z.string().nullable(), kind: z.enum(KINDS).optional() }));
  await locked(club.id, (tx) => setDefault(tx, club.id, b.users, b.group, b.kind));
  return clubDetail(club.id, userId);
};

/** POST /clubs/:id/group — a member picks their own group once. After that, only a coach moves them. */
export const chooseGroup: Handler = async (c) => {
  const userId = await c.user();
  const club = await loadClub(c.params[0]);
  const { group } = await c.body(z.object({ group: z.string({ message: "Choisis ton groupe." }) }));
  await locked(club.id, async (tx) => {
    const free = await tx.clubMembership.count({ where: { clubId: club.id, userId, status: "approved", homeGroupId: null } });
    if (!free) throw forbidden("Ton groupe est déjà choisi. Demande à ton coach pour en changer.");
    await setDefault(tx, club.id, [userId], group);
  });
  return clubDetail(club.id, userId);
};

/** POST /runs/:id/groups — for this session only, or with `always` for every session of its kind */
export const placeForRun: Handler = async (c) => {
  const userId = await c.user();
  const { s, ids } = await roster(c.params[0], userId);
  if (s.cancelledAt) throw new ApiError(409, "CANCELLED", "Cette sortie est annulée.");
  const b = await c.body(z.object({ users, group: z.string(), always: z.boolean().optional() }));
  const who = b.users.filter((id) => ids.has(id));
  const place = placer(s);
  if (place(b.group) !== b.group) throw noGroup();
  const rows = { sessionId: s.id, userId: { in: who } };
  if (b.always) {
    await locked(s.clubId!, async (tx) => {
      await setDefault(tx, s.clubId!, who, b.group, s.typeLabel);
      await tx.sessionAttendance.updateMany({ where: { ...rows, status: "joined" }, data: { groupId: b.group } });
      await tx.sessionAttendance.updateMany({ where: { ...rows, status: { not: "joined" } }, data: { groupId: null } });
    });
  } else {
    // A row without an answer keeps the group until the person replies.
    await prisma.$transaction([
      prisma.sessionAttendance.createMany({ data: who.map((id) => ({ sessionId: s.id, userId: id })), skipDuplicates: true }),
      prisma.sessionAttendance.updateMany({ where: rows, data: { groupId: b.group } }),
    ]);
  }
  return rollOf(s.id, userId);
};
