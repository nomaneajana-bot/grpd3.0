import { createHash, randomBytes } from "node:crypto";

import { prisma } from "./prisma";

const DAY = 24 * 60 * 60 * 1000;
/** Signed in until 90 days without opening the app. */
export const SESSION_MS = 90 * DAY;

export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function startSession(userId: string): Promise<string> {
  const token = newToken();
  await prisma.authSession.create({
    data: {
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + SESSION_MS),
    },
  });
  return token;
}

export async function userIdFromToken(token: string): Promise<string | null> {
  const row = await prisma.authSession.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (!row || row.expiresAt <= new Date()) return null;
  // Push the expiry forward at most once a day.
  if (row.expiresAt.getTime() - Date.now() < SESSION_MS - DAY) {
    await prisma.authSession.updateMany({
      where: { id: row.id },
      data: { expiresAt: new Date(Date.now() + SESSION_MS) },
    });
  }
  return row.userId;
}
