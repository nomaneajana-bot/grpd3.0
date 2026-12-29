import { ApiError } from "./http";
import { prisma } from "./prisma";

/** Count one attempt and refuse with a 429 once `max` is passed in the window. */
export async function limit(key: string, max: number, minutes: number) {
  const resetAt = new Date(Date.now() + minutes * 60_000);
  const [row] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits (key, count, "resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits."resetAt" <= ${new Date()} THEN 1 ELSE rate_limits.count + 1 END,
      "resetAt" = CASE WHEN rate_limits."resetAt" <= ${new Date()} THEN ${resetAt} ELSE rate_limits."resetAt" END
    RETURNING count`;
  if (row.count > max) {
    throw new ApiError(
      429,
      "TOO_MANY",
      "Trop d’essais. Attends quelques minutes puis recommence.",
    );
  }
}

export const clearLimit = (key: string) =>
  prisma.rateLimit.deleteMany({ where: { key } });
