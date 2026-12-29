// Runs every route against a real, disposable Postgres (DATABASE_URL).
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

import type { Attendance, ClubDetail, Me, Roll, RunDetail, RunInput, RunSummary } from "../../shared/types";
import { prisma } from "../prisma";
import { route } from "../router";
import { moroccoNow } from "../../shared/time";

if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("These tests write to the database: point DATABASE_URL at a local one.");
}

type Res<T> = { status: number; data: T; code?: string; message?: string };
type User = { token: string; me: Me; email: string };
type Mail = { to: string[]; subject: string; text: string };

let mails: Mail[] = [];
let mailStatus = 200;
const inbox = createServer(async (req, res) => {
  let s = "";
  for await (const c of req) s += c;
  if (mailStatus === 200) mails.push(...JSON.parse(s));
  res.writeHead(mailStatus).end("{}");
});

let ip = 0;
async function api<T = any>(method: string, path: string, body?: unknown, as?: User | string, raw?: string): Promise<Res<T>> {
  const token = typeof as === "string" ? as : as?.token;
  const res = await route(
    new Request(`https://grpd.test/api/v1/${path}`, {
      method,
      headers: {
        "x-real-ip": `10.0.0.${++ip}`,
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: method === "GET" ? undefined : (raw ?? JSON.stringify(body ?? {})),
    }),
  );
  const j = await res.json();
  return { status: res.status, data: j.data, code: j.error?.code, message: j.error?.message };
}

let n = 0;
async function person(name: string, more = {}): Promise<User> {
  const email = `p${++n}@test.ma`;
  const r = await api<{ token: string; me: Me }>("POST", "auth/register", { email, password: "motdepasse", name, ...more });
  assert.equal(r.status, 200, r.message);
  return { ...r.data, email };
}

const day = (plus: number) => {
  const d = new Date(`${moroccoNow().date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + plus);
  return d.toISOString().slice(0, 10);
};
const run = (more: Partial<RunInput> = {}): RunInput => ({
  cover: null,
  title: "Corniche au lever du soleil",
  place: "Corniche",
  meeting: "Devant le phare",
  city: "Casablanca",
  date: day(2),
  time: 390,
  km: 8,
  kind: "Footing",
  program: {},
  groups: ["B", "C"],
  clubId: null,
  ...more,
});
async function make(by: User, more: Partial<RunInput> = {}) {
  const r = await api<RunDetail>("POST", "runs", run(more), by);
  assert.equal(r.status, 200, r.message);
  return r.data;
}
async function club(by: User, members: User[] = []) {
  const c = await api<ClubDetail>("POST", "clubs", { name: "Les Lève-tôt", city: "Casablanca" }, by);
  assert.equal(c.status, 200, c.message);
  const inv = await api("POST", `clubs/${c.data.id}/invite`, {}, by);
  for (const m of members) assert.equal((await api("POST", `invites/${inv.data.code}`, {}, m)).status, 200);
  return { id: c.data.id, code: inv.data.code as string };
}

before(async () => {
  await new Promise<void>((ok) => inbox.listen(0, ok));
  process.env.RESEND_URL = `http://127.0.0.1:${(inbox.address() as AddressInfo).port}`;
  process.env.RESEND_API_KEY = "test";
  process.env.EMAIL_FROM = "grpd <salut@grpd.test>";
  await prisma.$executeRawUnsafe(
    `TRUNCATE app_users, clubs, sessions, rate_limits, auth_sessions, password_resets CASCADE`,
  );
});
after(async () => {
  inbox.close();
  await prisma.$disconnect();
});

test("account: register, stay signed in, sign out", async () => {
  const a = await person("Aya", { city: "Rabat", group: "B" });
  assert.deepEqual((await api("GET", "me", null, a)).data, { id: a.me.id, email: a.email, name: "Aya", city: "Rabat", group: "B" });
  assert.equal((await api("GET", "me")).status, 401);
  assert.equal((await api("GET", "me", null, "faux")).status, 401);
  assert.equal((await api("POST", "auth/register", { email: ` ${a.email.toUpperCase()} `, password: "motdepasse", name: "X" })).code, "EMAIL_TAKEN");
  assert.equal((await api("POST", "auth/register", { email: "nope", password: "motdepasse", name: "X" })).status, 400);
  assert.match((await api("POST", "auth/register", { email: "z@test.ma", password: "court", name: "X" })).message!, /8 caractères/);
  assert.equal((await api("POST", "auth/register", null, undefined, "{bad")).status, 400);
  const second = await api("POST", "auth/login", { email: a.email, password: "motdepasse" });
  assert.equal((await api("POST", "auth/logout", {}, a)).status, 200);
  assert.equal((await api("GET", "me", null, a)).status, 401, "signed out here");
  assert.equal((await api("GET", "me", null, second.data.token)).status, 200, "still signed in on the other device");
  const stored = await prisma.authSession.findMany();
  assert.ok(!JSON.stringify(stored).includes(second.data.token), "tokens are not stored readable");
});

test("account: an expired session is refused", async () => {
  const a = await person("Vieux");
  await prisma.authSession.updateMany({ where: { userId: a.me.id }, data: { expiresAt: new Date(0) } });
  assert.equal((await api("GET", "me", null, a)).status, 401);
});

test("account: wrong passwords are refused, then slowed down", async () => {
  const a = await person("Badr");
  for (let i = 0; i < 10; i++) {
    assert.equal((await api("POST", "auth/login", { email: a.email, password: "non" })).code, "BAD_LOGIN");
  }
  assert.equal((await api("POST", "auth/login", { email: a.email, password: "motdepasse" })).code, "TOO_MANY");
  await prisma.rateLimit.deleteMany();
  assert.equal((await api("POST", "auth/login", { email: a.email, password: "motdepasse" })).status, 200);
  assert.equal((await api("POST", "auth/login", { email: "inconnu@test.ma", password: "motdepasse" })).code, "BAD_LOGIN");
});

test("account: reset a password once, and only once", async () => {
  const a = await person("Chama");
  mails = [];
  assert.equal((await api("POST", "auth/forgot", { email: "inconnu@test.ma" })).status, 200);
  assert.equal(mails.length, 0);
  assert.equal((await api("POST", "auth/forgot", { email: a.email })).status, 200);
  const token = mails[0].text.match(/jeton=(\S+)/)![1];
  assert.equal((await api("POST", "auth/reset", { token: "faux", password: "nouveaumdp" })).code, "BAD_LINK");
  const tries = await Promise.all([1, 2].map(() => api("POST", "auth/reset", { token, password: "nouveaumdp" })));
  assert.deepEqual(tries.map((t) => t.status).sort(), [200, 400]);
  assert.equal((await api("GET", "me", null, a)).status, 401, "old devices are signed out");
  assert.equal((await api("POST", "auth/login", { email: a.email, password: "motdepasse" })).status, 401);
  assert.equal((await api("POST", "auth/login", { email: a.email, password: "nouveaumdp" })).status, 200);
  await api("POST", "auth/forgot", { email: a.email });
  await prisma.passwordReset.updateMany({ data: { expiresAt: new Date(0) } });
  const late = mails[1].text.match(/jeton=(\S+)/)![1];
  assert.equal((await api("POST", "auth/reset", { token: late, password: "nouveaumdp" })).code, "BAD_LINK");
});

test("account: without email set up, the app says so", async () => {
  const key = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  assert.deepEqual((await api("GET", "config")).data, { emails: false });
  assert.equal((await api("POST", "auth/forgot", { email: "a@test.ma" })).code, "NO_EMAIL");
  process.env.RESEND_API_KEY = key;
  assert.deepEqual((await api("GET", "config")).data, { emails: true });
});

test("profile: saved, and visible on runs", async () => {
  const a = await person("Dina");
  const r = await make(a);
  assert.equal((await api("PATCH", "me", { name: "Dounia", city: "Tanger", group: "A" }, a)).data.name, "Dounia");
  assert.equal((await api("PATCH", "me", { group: "Z" }, a)).status, 400);
  assert.equal((await api("PATCH", "me", { name: "  " }, a)).status, 400);
  assert.equal((await api("PATCH", "me", { name: "X" })).status, 401);
  assert.equal((await api("GET", `runs/${r.id}`, null, a)).data.host.name, "Dounia");
});

test("runs: create, find, and what a signed-out visitor sees", async () => {
  const a = await person("Hamza", { group: "A" });
  const r = await make(a, { title: "Ouverte" });
  assert.deepEqual(r.mine, { group: "B", bib: 1 }, "host runs in the nearest group");
  assert.equal(r.canManage, true);
  const seen = await api<RunDetail>("GET", `runs/${r.id}`);
  assert.equal(seen.data.runners, null);
  assert.deepEqual(seen.data.names, []);
  assert.equal(seen.data.total, 1);
  assert.equal(seen.data.canManage, false);
  const list = await api<RunSummary[]>("GET", "runs?city=Casablanca");
  assert.ok(list.data.some((x) => x.id === r.id));
  assert.ok(!(await api<RunSummary[]>("GET", "runs?city=Agadir")).data.some((x) => x.id === r.id));
  assert.ok((await api<RunSummary[]>("GET", "runs?city=Agadir", null, a)).data.some((x) => x.id === r.id), "mine always show");
  assert.equal((await api("GET", "runs/nope")).status, 404);
});

test("runs: bad input is refused", async () => {
  const a = await person("Ilyas");
  for (const bad of [{ title: " " }, { date: "2027-02-30" }, { date: day(-1) }, { time: 1500 }, { km: 0 }, { groups: [] }, { city: "Paris" }, { groups: ["Z"] }]) {
    const r = await api("POST", "runs", run(bad as Partial<RunInput>), a);
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.ok(r.message && !/required|expected|invalid/i.test(r.message), r.message);
  }
  assert.equal((await api("POST", "runs", run())).status, 401);
});

test("runs: join, change pace, leave, come back with the same bib", async () => {
  const [a, b, c] = [await person("Jad"), await person("Karim"), await person("Lina")];
  const r = await make(a);
  assert.equal((await api("POST", `runs/${r.id}/join`, { group: "C" })).status, 401);
  assert.equal((await api("POST", `runs/${r.id}/join`, { group: "A" }, b)).status, 400, "group not on this run");
  assert.equal((await api("POST", `runs/${r.id}/join`, {}, b)).status, 400);
  assert.deepEqual((await api("POST", `runs/${r.id}/join`, { group: "C" }, b)).data.mine, { group: "C", bib: 2 });
  assert.deepEqual((await api("POST", `runs/${r.id}/join`, { group: "B" }, c)).data.mine, { group: "B", bib: 3 });
  const changed = await api<RunDetail>("POST", `runs/${r.id}/join`, { group: "B" }, b);
  assert.deepEqual(changed.data.mine, { group: "B", bib: 2 });
  assert.equal(changed.data.total, 3);
  const left = await api<RunDetail>("POST", `runs/${r.id}/leave`, {}, b);
  assert.equal(left.data.mine, null);
  assert.equal(left.data.total, 2);
  assert.equal((await api("POST", `runs/${r.id}/join`, { group: "C" }, b)).data.mine.bib, 2);
  assert.deepEqual((await api<RunDetail>("GET", `runs/${r.id}`, null, a)).data.runners!.map((x) => x.name), ["Jad", "Karim", "Lina"]);
});

test("runs: many people joining at once get different bibs", async () => {
  const a = await person("Mehdi");
  const r = await make(a);
  const crowd = await Promise.all(Array.from({ length: 12 }, (_, i) => person(`Foule${i}`)));
  const res = await Promise.all(crowd.map((u) => api<RunDetail>("POST", `runs/${r.id}/join`, { group: "C" }, u)));
  assert.ok(res.every((x) => x.status === 200), JSON.stringify(res.map((x) => x.message)));
  assert.deepEqual(res.map((x) => x.data.mine!.bib).sort((x, y) => x - y), Array.from({ length: 12 }, (_, i) => i + 2));
});

test("runs: edit writes to the people who joined, nobody else can edit", async () => {
  const [a, b, c] = [await person("Nour"), await person("Omar"), await person("Pia")];
  const r = await make(a);
  await api("POST", `runs/${r.id}/join`, { group: "C" }, b);
  assert.equal((await api("PATCH", `runs/${r.id}`, run({ time: 420 }), b)).status, 403);
  assert.equal((await api("PATCH", `runs/${r.id}`, run({ time: 420 }), c)).status, 403);
  assert.equal((await api("PATCH", `runs/${r.id}`, run({ time: 420 }))).status, 401);
  mails = [];
  assert.equal((await api("PATCH", `runs/${r.id}`, run({ title: "Nouveau nom" }), a)).data.notified, 0);
  assert.equal(mails.length, 0, "a new name alone sends nothing");
  const e = await api("PATCH", `runs/${r.id}`, run({ title: "Nouveau nom", time: 420, groups: ["A", "B"] }), a);
  assert.equal(e.data.notified, 1);
  assert.equal(e.data.sent, true);
  assert.deepEqual(mails.map((m) => m.to[0]), [b.email]);
  assert.match(mails[0].text, new RegExp(`https://grpd.test/s/${r.id}`));
  assert.equal(e.data.run.counts.B, 2, "people move to the nearest group left");
  mailStatus = 500;
  assert.equal((await api("PATCH", `runs/${r.id}`, run({ time: 430 }), a)).data.sent, false);
  mailStatus = 200;
  assert.equal((await api("GET", `runs/${r.id}`)).data.time, 430, "saved even if the email failed");
});

test("runs: cancel", async () => {
  const [a, b] = [await person("Rita"), await person("Sami")];
  const r = await make(a);
  await api("POST", `runs/${r.id}/join`, { group: "C" }, b);
  assert.equal((await api("POST", `runs/${r.id}/cancel`, {}, b)).status, 403);
  mails = [];
  assert.equal((await api("POST", `runs/${r.id}/cancel`, {}, a)).data.run.cancelled, true);
  assert.deepEqual(mails.map((m) => m.to[0]), [b.email]);
  assert.equal((await api("POST", `runs/${r.id}/cancel`, {}, a)).data.notified, 0, "no second email");
  assert.equal((await api("POST", `runs/${r.id}/join`, { group: "C" }, await person("Tard"))).code, "CANCELLED");
  assert.equal((await api("PATCH", `runs/${r.id}`, run(), a)).code, "CANCELLED");
  assert.ok(!(await api<RunSummary[]>("GET", "runs")).data.some((x) => x.id === r.id));
  assert.ok((await api<RunSummary[]>("GET", "runs", null, b)).data.some((x) => x.id === r.id && x.cancelled), "who joined still sees it");
});

test("runs: a past run is closed", async () => {
  const [a, b] = [await person("Tarik"), await person("Umar")];
  const r = await make(a);
  await prisma.session.update({ where: { id: r.id }, data: { dateISO: day(-1) } });
  assert.equal((await api("GET", `runs/${r.id}`)).data.past, true);
  for (const what of ["join", "leave", "cancel"]) {
    assert.equal((await api("POST", `runs/${r.id}/${what}`, { group: "C" }, what === "join" ? b : a)).code, "PAST");
  }
  assert.equal((await api("PATCH", `runs/${r.id}`, run(), a)).code, "PAST");
  assert.ok(!(await api<RunSummary[]>("GET", "runs", null, a)).data.some((x) => x.id === r.id));
});

test("runs: rows made by the old app still open", async () => {
  const a = await person("Ancien");
  const s = await prisma.session.create({
    data: {
      title: "Vieille", spot: "Parc", dateLabel: "x", typeLabel: "Footing", volume: "5 km", targetPace: "6:00",
      estimatedDistanceKm: 5, recommendedGroupId: "A", hostUserId: "disparu", dateISO: day(3), timeMinutes: 400,
      paceGroups: [{ id: "A", label: "A" }, { id: "B", label: "B" }],
    },
  });
  const r = await api<RunDetail>("GET", `runs/${s.id}`);
  assert.deepEqual(r.data.groups.map((g) => g.id), ["A", "B"]);
  assert.equal(r.data.host.name, "Ancien membre");
  assert.equal((await api("POST", `runs/${s.id}/join`, { group: "A" }, a)).data.mine.bib, 1);
});

test("club: invite link, members, and outsiders", async () => {
  const [a, b, c] = [await person("Walid"), await person("Yasmine"), await person("Zineb")];
  const k = await club(a, [b]);
  const seen = await api("GET", `invites/${k.code}`);
  assert.equal(seen.data.name, "Les Lève-tôt");
  assert.equal(seen.data.members, 2);
  assert.equal((await api("GET", "invites/FAUX")).status, 404);
  assert.equal((await api("POST", `invites/${k.code}`)).status, 401);
  const outside = await api<ClubDetail>("GET", `clubs/${k.id}`, null, c);
  assert.deepEqual(outside.data.people, [], "outsiders don't see who is in");
  assert.deepEqual((await api<ClubDetail>("GET", `clubs/${k.id}`, null, b)).data.people.map((p) => [p.name, p.role]), [["Walid", "admin"], ["Yasmine", "member"]]);
  assert.equal((await api("GET", `clubs/${k.id}`)).status, 401);
  for (const u of [b, c]) {
    assert.equal((await api("POST", `clubs/${k.id}/invite`, {}, u)).status, 403);
    assert.equal((await api("PATCH", `clubs/${k.id}`, { name: "Pris", city: "Rabat" }, u)).status, 403);
    assert.equal((await api("POST", `clubs/${k.id}/members/${b.me.id}`, { action: "promote" }, u)).status, 403);
  }
  assert.equal((await api("POST", `clubs/${k.id}/invite`, {}, a)).data.code, k.code, "same link each time");
  const fresh = (await api("POST", `clubs/${k.id}/invite`, { renew: true }, a)).data.code;
  assert.notEqual(fresh, k.code);
  assert.equal((await api("POST", `invites/${k.code}`, {}, c)).status, 404, "the old link stops working");
  assert.equal((await api("PATCH", `clubs/${k.id}`, { name: "Aube", city: "Rabat" }, a)).data.name, "Aube");
});

test("club: ask, accept, refuse, remove", async () => {
  const [a, b, c] = [await person("Adil"), await person("Basma"), await person("Driss")];
  const k = await club(a);
  assert.ok((await api("GET", "clubs?q=lève", null, b)).data.others.some((x: any) => x.id === k.id));
  assert.equal((await api("POST", `clubs/${k.id}/request`, {}, b)).data.status, "pending");
  await api("POST", `clubs/${k.id}/request`, {}, c);
  assert.deepEqual((await api<ClubDetail>("GET", `clubs/${k.id}`, null, b)).data.people, [], "still outside while waiting");
  assert.equal((await api("POST", `clubs/${k.id}/members/${b.me.id}`, { action: "accept" }, b)).status, 403);
  assert.deepEqual((await api<ClubDetail>("GET", `clubs/${k.id}`, null, a)).data.requests.map((p) => p.name).sort(), ["Basma", "Driss"]);
  const ok = await api<ClubDetail>("POST", `clubs/${k.id}/members/${b.me.id}`, { action: "accept" }, a);
  assert.equal(ok.data.members, 2);
  assert.equal((await api("POST", `clubs/${k.id}/members/${b.me.id}`, { action: "accept" }, a)).code, "GONE");
  assert.equal((await api<ClubDetail>("POST", `clubs/${k.id}/members/${c.me.id}`, { action: "refuse" }, a)).data.requests.length, 0);
  assert.equal((await api("POST", `clubs/${k.id}/request`, {}, c)).data.status, "pending", "can ask again");
  const closed = await make(a, { clubId: k.id });
  await api("POST", `runs/${closed.id}/join`, { group: "C" }, b);
  await api("POST", `clubs/${k.id}/members/${b.me.id}`, { action: "remove" }, a);
  assert.equal((await api<RunDetail>("GET", `runs/${closed.id}`, null, a)).data.total, 1, "off the club's runs too");
  assert.equal((await api("GET", `runs/${closed.id}`, null, b)).code, "CLUB_ONLY");
});

test("club: runs stay closed to everyone outside", async () => {
  const [a, b, c] = [await person("Fadel"), await person("Ghita"), await person("Hiba")];
  const k = await club(a, [b]);
  const r = await make(b, { clubId: k.id, title: "Secrète" });
  assert.equal(r.clubOnly, true);
  for (const u of [undefined, c]) {
    const x = await api("GET", `runs/${r.id}`, null, u);
    assert.equal(x.code, "CLUB_ONLY");
    assert.ok(!JSON.stringify(x).includes("Secrète"));
    assert.ok(!(await api<RunSummary[]>("GET", "runs", null, u)).data.some((y) => y.id === r.id));
  }
  assert.equal((await api("POST", `runs/${r.id}/join`, { group: "C" }, c)).code, "CLUB_ONLY");
  assert.equal((await api("PATCH", `runs/${r.id}`, run(), c)).code, "CLUB_ONLY");
  assert.deepEqual((await api<ClubDetail>("GET", `clubs/${k.id}`, null, c)).data.runs, []);
  assert.equal((await api("POST", "runs", run({ clubId: k.id }), c)).status, 403);
  const mine = await make(c);
  assert.equal((await api("PATCH", `runs/${mine.id}`, run({ clubId: k.id }), c)).status, 403);
  assert.ok((await api<RunSummary[]>("GET", "runs", null, a)).data.some((y) => y.id === r.id));
  assert.equal((await api("PATCH", `runs/${r.id}`, run({ clubId: k.id, time: 500 }), a)).status, 200, "club admin can edit");
});

test("club: closing a public run drops people outside the club", async () => {
  const [a, b, c] = [await person("Imane"), await person("Jalil"), await person("Kenza")];
  const k = await club(a, [b]);
  const r = await make(a);
  await api("POST", `runs/${r.id}/join`, { group: "C" }, b);
  await api("POST", `runs/${r.id}/join`, { group: "C" }, c);
  const e = await api("PATCH", `runs/${r.id}`, run({ clubId: k.id }), a);
  assert.deepEqual(e.data.run.runners.map((x: any) => x.name), ["Imane", "Jalil"]);
});

test("club: there is always someone in charge", async () => {
  const [a, b] = [await person("Laila"), await person("Mounir")];
  const k = await club(a, [b]);
  assert.equal((await api("POST", `clubs/${k.id}/leave`, {}, a)).code, "LAST_ADMIN");
  assert.equal((await api("POST", `clubs/${k.id}/members/${a.me.id}`, { action: "demote" }, a)).code, "LAST_ADMIN");
  assert.equal((await api("POST", `clubs/${k.id}/members/${b.me.id}`, { action: "promote" }, a)).status, 200);
  assert.equal((await api("POST", `clubs/${k.id}/leave`, {}, a)).status, 200);
  assert.equal((await api("GET", `clubs/${k.id}`, null, b)).data.role, "admin");
  assert.equal((await api("POST", `clubs/${k.id}/leave`, {}, b)).status, 200);
  assert.equal((await api("GET", `clubs/${k.id}`, null, b)).status, 404, "an empty club goes away");
});

test("account: delete cancels runs, warns people, hands the club over", async () => {
  const [a, b] = [await person("Naima"), await person("Othman")];
  const k = await club(a, [b]);
  const hosted = await make(a);
  const other = await make(b);
  await api("POST", `runs/${hosted.id}/join`, { group: "C" }, b);
  await api("POST", `runs/${other.id}/join`, { group: "C" }, a);
  assert.equal((await api("DELETE", "me", { password: "non" }, a)).code, "BAD_PASSWORD");
  assert.equal((await api("DELETE", "me", { password: "motdepasse" })).status, 401);
  mails = [];
  assert.equal((await api("DELETE", "me", { password: "motdepasse" }, a)).status, 200);
  assert.deepEqual(mails.map((m) => m.to[0]), [b.email]);
  assert.equal((await api("GET", "me", null, a)).status, 401);
  assert.equal((await api("POST", "auth/login", { email: a.email, password: "motdepasse" })).status, 401);
  assert.equal((await api("GET", `runs/${hosted.id}`)).data.cancelled, true);
  assert.equal((await api("GET", `runs/${other.id}`)).data.total, 1);
  assert.equal((await api("GET", `clubs/${k.id}`, null, b)).data.role, "admin");
  assert.equal((await api("POST", "auth/register", { email: a.email, password: "motdepasse", name: "Retour" })).status, 200);
});

const CLUB_GROUPS = [
  { id: "M", name: "Marathon", pace: "" },
  { id: "A", name: "", pace: "4:10 à 4:40" },
  { id: "B1", name: "", pace: "" },
  { id: "B2", name: "", pace: "" },
  { id: "D", name: "", pace: "" },
];

test("runs: a chosen cover, or the automatic one", async () => {
  const a = await person("Coach Yto");
  const r = await make(a, { cover: "piste" });
  assert.equal(r.cover, "piste");
  const { cover: _, ...old } = run();
  assert.equal((await api("PATCH", `runs/${r.id}`, old, a)).data.run.cover, "piste", "not sent means not changed");
  assert.equal((await api("PATCH", `runs/${r.id}`, run(), a)).data.run.cover, null, "back to automatic");
  assert.equal((await api("POST", "runs", { ...run(), cover: "https://x.test/a.png" }, a)).status, 400);
});

test("coach: a program for one or several groups, kept clean, and shown to who may see the run", async () => {
  const [a, b, c] = [await person("Coach Ali"), await person("Bouchra"), await person("Celia")];
  const k = await club(a, [b]);
  const r = await make(a, {
    clubId: k.id,
    kind: "Fractionné",
    program: {
      all: " Échauffement ",
      parts: [
        { groups: ["B", "C", "A"], km: 12, text: " 8 x 400 m " },
        { groups: ["A"], text: "pas sur cette sortie" },
        { groups: ["C"], text: " " },
      ],
      notes: " ",
    },
  });
  assert.deepEqual(r.program, { all: "Échauffement", parts: [{ groups: ["B", "C"], km: 12, text: "8 x 400 m" }] });
  assert.equal(r.kind, "Fractionné");
  assert.deepEqual((await api<RunDetail>("GET", `runs/${r.id}`, null, b)).data.program, r.program);
  assert.ok(!JSON.stringify(await api("GET", `runs/${r.id}`, null, c)).includes("400"));
  assert.equal((await api("POST", "runs", run({ program: { all: "x".repeat(3001) } }), a)).status, 400);
  assert.equal((await api("POST", "runs", run({ program: { parts: [{ groups: [], text: "x" }] } }), a)).status, 400);
  const { program: _, ...old } = run({ clubId: k.id });
  assert.deepEqual((await api("PATCH", `runs/${r.id}`, old, a)).data.run.program, r.program, "not sent means not changed");
  assert.deepEqual((await api("PATCH", `runs/${r.id}`, run({ clubId: k.id }), a)).data.run.program, {}, "emptied");
});

test("coach: a club's own groups, on its runs and for its people", async () => {
  const [a, b, c] = [await person("Coach Dalia"), await person("Elias"), await person("Fadwa")];
  const k = await club(a, [b, c]);
  const before = await make(a, { clubId: k.id });
  assert.deepEqual((await api<ClubDetail>("GET", `clubs/${k.id}`, null, a)).data.groups.map((g) => g.id), ["A", "B", "C", "D"]);
  await api("POST", `clubs/${k.id}/group`, { group: "B" }, c);
  const save = (groups: unknown, by = a) => api<ClubDetail>("PATCH", `clubs/${k.id}`, { groups }, by);
  assert.equal((await save(CLUB_GROUPS, b)).status, 403);
  for (const bad of [[], [{ id: "", name: "", pace: "" }], [{ id: "LONG", name: "", pace: "" }], [CLUB_GROUPS[0], { ...CLUB_GROUPS[1], id: "m" }]]) {
    assert.equal((await save(bad)).status, 400);
  }
  const saved = (await save(CLUB_GROUPS)).data;
  assert.deepEqual(saved.groups, CLUB_GROUPS);
  assert.equal(saved.name, "Les Lève-tôt", "the name stays");
  assert.equal(saved.people.find((p) => p.id === c.me.id)!.group, null, "B is gone");

  // A member chooses once; an outsider or a second choice is refused.
  const choose = (group: string, by: User) => api<ClubDetail>("POST", `clubs/${k.id}/group`, { group }, by);
  assert.equal((await choose("B", b)).status, 400);
  assert.equal((await choose("B2", b)).data.people.find((p) => p.id === b.me.id)!.group, "B2");
  assert.equal((await choose("M", b)).status, 403);
  assert.equal((await choose("M", await person("Dehors"))).status, 403);

  const r = await make(a, { clubId: k.id, groups: ["D", "B2", "M"] });
  assert.deepEqual(r.groups.map((g) => g.id), ["M", "B2", "D"], "in the club's order");
  assert.equal(r.groups[0].name, "Marathon");
  const seen = (await api<RunDetail>("GET", `runs/${r.id}`, null, b)).data;
  assert.equal(seen.usual, "B2");
  assert.equal((await api("POST", `runs/${r.id}/join`, { group: "B1" }, b)).status, 400);
  assert.equal((await api<RunDetail>("POST", `runs/${r.id}/join`, { group: "B2" }, b)).data.mine!.group, "B2");
  assert.equal((await api("POST", "runs", run({ clubId: k.id, groups: ["C"] }), a)).status, 400, "not a group of this club");
  assert.equal((await api("POST", "runs", run({ groups: ["M"] }), a)).status, 400, "open runs use A to D");

  // The run from before keeps its groups, and can still be edited.
  const kept = (await api<RunDetail>("GET", `runs/${before.id}`, null, a)).data;
  assert.deepEqual(kept.groups.map((g) => g.id), before.groups.map((g) => g.id));
  assert.equal((await api("PATCH", `runs/${before.id}`, run({ clubId: k.id, groups: kept.groups.map((g) => g.id) }), a)).status, 200);
});

test("coach: named by the admin, can run the club but not name others", async () => {
  const [a, b, c] = [await person("Farah"), await person("Coach Ghali"), await person("Hind")];
  const k = await club(a, [b, c]);
  const act = (who: User, action: string, by: User, more = {}) => api<ClubDetail>("POST", `clubs/${k.id}/members/${who.me.id}`, { action, ...more }, by);
  assert.equal((await act(b, "coach", b)).status, 403);
  assert.equal((await act(a, "coach", a)).code, "LAST_ADMIN");
  assert.equal((await act(b, "coach", a)).data.people.find((p) => p.id === b.me.id)!.role, "coach");
  assert.equal((await act(c, "coach", b)).status, 403);
  assert.equal((await act(c, "promote", b)).status, 403);
  assert.equal((await act(a, "remove", b)).status, 403);
  assert.equal((await api("PATCH", `clubs/${k.id}`, { groups: CLUB_GROUPS }, b)).status, 200, "a coach sets the groups");
});

test("coach: default groups follow into every session, with changes for one session, one kind, or many people", async () => {
  const [a, b, c, d, out] = [await person("Coach Omar"), await person("Bilal"), await person("Chama"), await person("Driss"), await person("Dehors")];
  const k = await club(a, [b, c, d]);
  const ids = [b, c, d].map((x) => x.me.id);
  const place = (users: string[], group: string | null, by = a, kind?: string) => api<ClubDetail>("POST", `clubs/${k.id}/groups`, { users, group, kind }, by);
  const one = (r: string, users: string[], group: string, always = false, by = a) => api<Roll>("POST", `runs/${r}/groups`, { users, group, always }, by);
  const seen = async (r: string) => Object.fromEntries((await api<Roll>("GET", `runs/${r}/roll`, null, a)).data.people.map((p) => [p.name, p.group]));
  const all = ["A", "B", "C", "D"];

  assert.equal((await place(ids, "A", b)).status, 403);
  assert.equal((await place(ids, "Z")).status, 400);
  assert.equal((await place([], "A")).status, 400);
  assert.deepEqual((await place([...ids, out.me.id], "B")).data.people.filter((p) => p.group === "B").length, 3, "three at once, and nobody from outside");

  const track = await make(a, { clubId: k.id, kind: "Fractionné", groups: all });
  const later = await make(a, { clubId: k.id, kind: "Fractionné", groups: all, date: day(9) });
  const easy = await make(a, { clubId: k.id, kind: "Footing", groups: ["C", "D"] });
  assert.deepEqual(await seen(track.id), { "Coach Omar": "C", Bilal: "B", Chama: "B", Driss: "B" });
  assert.equal((await seen(easy.id)).Bilal, "C", "the closest group when theirs is not on the session");

  // One session only.
  assert.equal((await one(track.id, [b.me.id], "A", false, c)).status, 403);
  assert.equal((await one(track.id, [b.me.id], "A", false, out)).status, 403);
  assert.equal((await one(easy.id, [b.me.id], "A")).status, 400);
  const moved = (await one(track.id, [b.me.id, c.me.id, out.me.id], "A")).data;
  assert.deepEqual(moved.people.map((p) => [p.name, p.group, p.answer]), [["Bilal", "A", null], ["Chama", "A", null], ["Coach Omar", "C", "yes"], ["Driss", "B", null]]);
  assert.equal((await seen(later.id)).Bilal, "B", "the next session is not touched");
  assert.equal((await api<RunDetail>("GET", `runs/${track.id}`, null, b)).data.usual, "A", "the runner sees it");
  assert.equal((await api<RunDetail>("GET", `runs/${track.id}`, null, b)).data.total, 1, "being placed is not joining");

  // Someone who joined follows a new default; a change made for one session stays.
  await api("POST", `runs/${later.id}/join`, { group: "B" }, d);
  await api("POST", `runs/${track.id}/join`, { group: "A" }, b);
  await place(ids, "D");
  assert.deepEqual(await seen(later.id), { "Coach Omar": "C", Bilal: "D", Chama: "D", Driss: "D" });
  assert.deepEqual(await seen(track.id), { "Coach Omar": "C", Bilal: "A", Chama: "A", Driss: "D" });

  // Every session of that kind, and no other.
  await one(track.id, [d.me.id, c.me.id], "B", true);
  assert.deepEqual(await seen(later.id), { "Coach Omar": "C", Bilal: "D", Chama: "B", Driss: "B" });
  assert.equal((await seen(track.id)).Chama, "B");
  assert.equal((await seen(easy.id)).Driss, "D");
  assert.equal((await seen((await make(a, { clubId: k.id, kind: "Fractionné", groups: all })).id)).Driss, "B", "new sessions too");
  assert.deepEqual((await place([d.me.id], null, a, "Fractionné")).data.people.find((p) => p.id === d.me.id)!.byKind, {});
  assert.equal((await seen(later.id)).Driss, "D", "back to the usual group");
});

test("coach: replies, roll call and attendance", async () => {
  const [a, b, c, d, out] = [await person("Coach Ines"), await person("Jihane"), await person("Kamal"), await person("Leila"), await person("Dehors")];
  const k = await club(a, [b, c, d]);
  const r = await make(a, { clubId: k.id });
  await api("POST", `runs/${r.id}/join`, { group: "C" }, b);
  const no = await api<RunDetail>("POST", `runs/${r.id}/leave`, {}, c);
  assert.deepEqual([no.data.answer, no.data.mine, no.data.total], ["no", null, 2]);
  const roll = () => api<Roll>("GET", `runs/${r.id}/roll`, null, a);
  const by = (x: Roll) => Object.fromEntries(x.people.map((p) => [p.name, [p.answer, p.present]]));
  assert.deepEqual(by((await roll()).data), { "Coach Ines": ["yes", null], Jihane: ["yes", null], Kamal: ["no", null], Leila: [null, null] });
  assert.equal((await roll()).data.open, false);
  const present = [b.me.id, d.me.id, out.me.id];
  assert.equal((await api("POST", `runs/${r.id}/roll`, { present }, a)).code, "TOO_EARLY");
  await prisma.session.update({ where: { id: r.id }, data: { dateISO: day(-1) } });
  for (const u of [b, out]) {
    assert.equal((await api("GET", `runs/${r.id}/roll`, null, u)).status, 403);
    assert.equal((await api("POST", `runs/${r.id}/roll`, { present }, u)).status, 403);
    assert.equal((await api("GET", `clubs/${k.id}/attendance`, null, u)).status, 403);
  }
  assert.equal((await api("GET", `runs/${r.id}/roll`)).status, 401);
  assert.equal((await api<Attendance>("GET", `clubs/${k.id}/attendance`, null, a)).data.runs[0].taken, false);
  const took = await api<Roll>("POST", `runs/${r.id}/roll`, { present }, a);
  assert.deepEqual(by(took.data), { "Coach Ines": ["yes", false], Jihane: ["yes", true], Kamal: ["no", false], Leila: [null, true] }, "someone outside the club is left out");
  assert.equal(took.data.taken, true);
  assert.equal((await api<RunDetail>("GET", `runs/${r.id}`, null, a)).data.total, 2, "a roll call doesn't change who joined");
  await api("POST", `runs/${r.id}/roll`, { present: [a.me.id, b.me.id] }, a);
  const sum = (await api<Attendance>("GET", `clubs/${k.id}/attendance`, null, a)).data;
  assert.deepEqual([sum.runs[0].present, sum.runs[0].excused, sum.runs[0].total, sum.runs[0].taken], [2, 1, 4, true]);
  assert.deepEqual(sum.people.map((p) => [p.name, p.present, p.excused, p.total]), [["Coach Ines", 1, 0, 1], ["Jihane", 1, 0, 1], ["Kamal", 0, 1, 1], ["Leila", 0, 0, 1]]);
  const open = await make(b);
  assert.equal((await api("GET", `runs/${open.id}/roll`, null, b)).status, 403, "roll calls are for clubs");
});

test("unknown addresses and methods", async () => {
  assert.equal((await api("GET", "admin")).status, 404);
  assert.equal((await api("GET", "runs/a/b/c")).status, 404);
  assert.equal((await api("DELETE", "runs")).status, 405);
  assert.equal((await api("GET", "runs/%E0%A4%A")).status, 400);
  assert.equal((await api("GET", "health")).data.database, "ready");
});
