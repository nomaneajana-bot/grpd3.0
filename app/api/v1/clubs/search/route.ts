// GET /api/v1/clubs/search?q= — find public clubs by name (signed-in users only).
// Invite-only clubs ("members" visibility) are never listed: they join by key.

import { NextRequest } from "next/server";

import { jsonError, jsonOk } from "../../../../../lib/server/api-response";
import { requireAuth } from "../../../../../lib/server/auth-helpers";
import { prisma } from "../../../../../lib/server/prisma";

const MAX_RESULTS = 10;

export async function GET(req: NextRequest) {
  try {
    await requireAuth(req);
    const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
    if (q.length < 2) return jsonOk({ clubs: [] });
    if (q.length > 80) {
      return jsonError("Query too long", "VALIDATION_ERROR", 400);
    }

    const clubs = await prisma.club.findMany({
      where: {
        visibility: "public",
        name: { contains: q, mode: "insensitive" },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        description: true,
        visibility: true,
        createdAt: true,
      },
      orderBy: { name: "asc" },
      take: MAX_RESULTS,
    });

    return jsonOk({ clubs });
  } catch (e) {
    if (e instanceof Error && e.message === "UNAUTHORIZED") {
      return jsonError("Unauthorized", "UNAUTHORIZED", 401);
    }
    console.error("Search clubs:", e);
    return jsonError("Internal server error", "INTERNAL_ERROR", 500);
  }
}
