import { z } from "zod";

import { CITIES, GROUPS, type Group, type Me } from "../../shared/types";
import { hashToken, newToken, startSession } from "../auth";
import { emailReady, sendMails } from "../email";
import { ApiError, type Handler } from "../http";
import {
  hashPassword,
  isValidEmail,
  normalizeEmail,
  verifyPassword,
} from "../password";
import { prisma } from "../prisma";
import { clearLimit, limit } from "../rateLimit";
import { removeFromClub } from "./clubs";
import { cancelRuns } from "./runs";

const email = z
  .string({ required_error: "Écris ton email." })
  .max(254)
  .transform(normalizeEmail)
  .refine(isValidEmail, "Cet email n’a pas l’air complet.");
const password = z
  .string({ required_error: "Choisis un mot de passe." })
  .min(8, "Choisis un mot de passe d’au moins 8 caractères.")
  .max(128, "Ce mot de passe est trop long.");
const name = z
  .string({ required_error: "Écris ton prénom." })
  .trim()
  .min(1, "Écris ton prénom.")
  .max(24, "Garde un prénom de 24 caractères au plus.");
const city = z.enum(CITIES, { message: "Choisis une ville de la liste." });
const group = z.enum(GROUPS, { message: "Choisis un groupe d’allure." });

type UserRow = {
  id: string;
  email: string;
  displayName: string | null;
  city: string | null;
  paceGroup: string | null;
};

export const toMe = (u: UserRow): Me => ({
  id: u.id,
  email: u.email,
  name: u.displayName ?? u.email.split("@")[0],
  city: u.city ?? "Casablanca",
  group: (GROUPS as readonly string[]).includes(u.paceGroup ?? "")
    ? (u.paceGroup as Group)
    : "C",
});

/** The account behind the token. A deleted account counts as signed out. */
async function account(userId: string) {
  const u = await prisma.appUser.findUnique({ where: { id: userId } });
  if (!u) throw new ApiError(401, "UNAUTHORIZED", "Connecte-toi pour continuer.");
  return u;
}

// Same work whether the email exists or not, so timing gives nothing away.
const DUMMY = hashPassword("no-such-account");

export const config: Handler = async () => ({ emails: emailReady() });

export const register: Handler = async (c) => {
  const b = await c.body(
    z.object({ email, password, name, city: city.optional(), group: group.optional() }),
  );
  await limit(`register:${c.ip}`, 20, 60);
  if (await prisma.appUser.findUnique({ where: { email: b.email } })) {
    throw new ApiError(409, "EMAIL_TAKEN", "Un compte existe déjà avec cet email.");
  }
  let u;
  try {
    u = await prisma.appUser.create({
      data: {
        email: b.email,
        passwordHash: hashPassword(b.password),
        displayName: b.name,
        city: b.city ?? "Casablanca",
        paceGroup: b.group ?? "C",
      },
    });
  } catch (e) {
    // Two sign-ups at the same instant: the second one loses.
    if ((e as { code?: string }).code === "P2002") {
      throw new ApiError(409, "EMAIL_TAKEN", "Un compte existe déjà avec cet email.");
    }
    throw e;
  }
  return { token: await startSession(u.id), me: toMe(u) };
};

export const login: Handler = async (c) => {
  const b = await c.body(z.object({ email, password: z.string().min(1, "Écris ton mot de passe.").max(128) }));
  await limit(`login-ip:${c.ip}`, 60, 15);
  await limit(`login:${b.email}`, 10, 15);
  const u = await prisma.appUser.findUnique({ where: { email: b.email } });
  if (!verifyPassword(b.password, u?.passwordHash ?? DUMMY) || !u) {
    throw new ApiError(401, "BAD_LOGIN", "Email ou mot de passe incorrect.");
  }
  await clearLimit(`login:${b.email}`);
  return { token: await startSession(u.id), me: toMe(u) };
};

export const logout: Handler = async (c) => {
  if (c.token) {
    await prisma.authSession.deleteMany({ where: { tokenHash: hashToken(c.token) } });
  }
  return {};
};

export const forgot: Handler = async (c) => {
  const b = await c.body(z.object({ email }));
  if (!emailReady()) {
    throw new ApiError(503, "NO_EMAIL", "L’envoi d’emails n’est pas encore activé.");
  }
  await limit(`forgot-ip:${c.ip}`, 20, 60);
  await limit(`forgot:${b.email}`, 5, 60);
  const u = await prisma.appUser.findUnique({ where: { email: b.email } });
  if (u) {
    const token = newToken();
    await prisma.passwordReset.create({
      data: {
        userId: u.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 60 * 60_000),
      },
    });
    const sent = await sendMails([
      {
        to: u.email,
        subject: "Ton nouveau mot de passe grpd",
        text: `Salut ${toMe(u).name},\n\nChoisis un nouveau mot de passe ici :\n${c.origin}/reinitialiser?jeton=${token}\n\nLe lien marche une heure. Si tu n’as rien demandé, ignore cet email.\n\ngrpd`,
      },
    ]);
    if (!sent) throw new ApiError(502, "EMAIL_FAILED", "L’email n’est pas parti. Réessaie dans un instant.");
  }
  // The same answer for unknown emails.
  return {};
};

export const reset: Handler = async (c) => {
  const b = await c.body(z.object({ token: z.string().min(1), password }));
  await limit(`reset:${c.ip}`, 20, 60);
  const bad = new ApiError(400, "BAD_LINK", "Ce lien a expiré ou a déjà servi. Demandes-en un nouveau.");
  const row = await prisma.passwordReset.findUnique({
    where: { tokenHash: hashToken(b.token) },
    include: { user: true },
  });
  if (!row) throw bad;
  await prisma.$transaction(async (tx) => {
    const used = await tx.passwordReset.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (!used.count) throw bad;
    await tx.appUser.update({
      where: { id: row.userId },
      data: { passwordHash: hashPassword(b.password) },
    });
    // Sign every device out, and burn any other link still waiting.
    await tx.authSession.deleteMany({ where: { userId: row.userId } });
    await tx.passwordReset.updateMany({
      where: { userId: row.userId, usedAt: null },
      data: { usedAt: new Date() },
    });
  });
  await clearLimit(`login:${row.user.email}`);
  return { token: await startSession(row.userId), me: toMe(row.user) };
};

export const getMe: Handler = async (c) => toMe(await account(await c.user()));

export const patchMe: Handler = async (c) => {
  const u = await account(await c.user());
  const b = await c.body(
    z.object({ name: name.optional(), city: city.optional(), group: group.optional() }),
  );
  return toMe(
    await prisma.appUser.update({
      where: { id: u.id },
      data: { displayName: b.name, city: b.city, paceGroup: b.group },
    }),
  );
};

export const deleteMe: Handler = async (c) => {
  const u = await account(await c.user());
  const b = await c.body(z.object({ password: z.string().min(1, "Écris ton mot de passe.") }));
  await limit(`delete:${u.id}`, 10, 15);
  if (!verifyPassword(b.password, u.passwordHash)) {
    throw new ApiError(403, "BAD_PASSWORD", "Ce mot de passe n’est pas le bon.");
  }
  await cancelRuns({ hostUserId: u.id }, u.id, c.origin);
  const clubs = await prisma.clubMembership.findMany({ where: { userId: u.id } });
  for (const m of clubs) await removeFromClub(m.clubId, u.id, { handOver: true, origin: c.origin });
  await prisma.$transaction([
    prisma.sessionAttendance.deleteMany({ where: { userId: u.id } }),
    prisma.sessionTag.deleteMany({
      where: { OR: [{ taggedUserId: u.id }, { taggedByUserId: u.id }] },
    }),
    prisma.appUser.delete({ where: { id: u.id } }),
  ]);
  return {};
};
