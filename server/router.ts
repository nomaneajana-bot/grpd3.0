import { ApiError, makeCtx, type Handler } from "./http";
import { prisma } from "./prisma";
import * as account from "./routes/account";
import * as clubs from "./routes/clubs";
import * as groups from "./routes/groups";
import * as runs from "./routes/runs";

const health: Handler = async () => {
  await prisma.$queryRaw`SELECT 1`;
  return { database: "ready" };
};

/** Every address the app can call. `:x` parts arrive in `params`, in order. */
const ROUTES: [string, string, Handler][] = [
  ["GET", "health", health],
  ["GET", "config", account.config],
  ["POST", "auth/register", account.register],
  ["POST", "auth/login", account.login],
  ["POST", "auth/logout", account.logout],
  ["POST", "auth/forgot", account.forgot],
  ["POST", "auth/reset", account.reset],
  ["GET", "me", account.getMe],
  ["PATCH", "me", account.patchMe],
  ["DELETE", "me", account.deleteMe],
  ["GET", "runs", runs.listRuns],
  ["POST", "runs", runs.createRun],
  ["GET", "runs/:id", runs.getRun],
  ["PATCH", "runs/:id", runs.patchRun],
  ["POST", "runs/:id/cancel", runs.cancelRun],
  ["POST", "runs/:id/join", runs.joinRun],
  ["POST", "runs/:id/leave", runs.leaveRun],
  ["GET", "runs/:id/roll", runs.getRoll],
  ["POST", "runs/:id/roll", runs.takeRoll],
  ["POST", "runs/:id/groups", groups.placeForRun],
  ["GET", "clubs", clubs.listClubs],
  ["POST", "clubs", clubs.createClub],
  ["GET", "clubs/:id", clubs.getClub],
  ["PATCH", "clubs/:id", clubs.patchClub],
  ["GET", "clubs/:id/attendance", clubs.getAttendance],
  ["POST", "clubs/:id/request", clubs.requestClub],
  ["POST", "clubs/:id/group", groups.chooseGroup],
  ["POST", "clubs/:id/groups", groups.placeMembers],
  ["POST", "clubs/:id/leave", clubs.leaveClub],
  ["POST", "clubs/:id/invite", clubs.inviteToClub],
  ["POST", "clubs/:id/members/:user", clubs.manageMember],
  ["GET", "invites/:code", clubs.getInvite],
  ["POST", "invites/:code", clubs.acceptInvite],
];

const TABLE = ROUTES.map(([method, path, handler]) => ({
  method,
  handler,
  re: new RegExp(`^${path.replace(/:\w+/g, "([^/]+)")}$`),
}));

const send = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const fail = (status: number, code: string, message: string) =>
  send(status, { ok: false, error: { code, message } });

export async function route(req: Request): Promise<Response> {
  try {
    const path = new URL(req.url).pathname.replace(/^\/api\/v1\/?/, "").replace(/\/$/, "");
    const hits = TABLE.filter((r) => r.re.test(path));
    if (!hits.length) return fail(404, "NOT_FOUND", "Adresse inconnue.");
    const hit = hits.find((r) => r.method === req.method);
    if (!hit) return fail(405, "METHOD", "Action inconnue.");
    const params = path.match(hit.re)!.slice(1).map(decodeURIComponent);
    return send(200, { ok: true, data: await hit.handler(makeCtx(req, params)) });
  } catch (e) {
    if (e instanceof ApiError) return fail(e.status, e.code, e.message);
    if (e instanceof URIError) return fail(400, "INVALID", "Adresse mal formée.");
    console.error("API:", req.method, e);
    return fail(500, "SERVER", "Un souci de notre côté. Réessaie dans un instant.");
  }
}
