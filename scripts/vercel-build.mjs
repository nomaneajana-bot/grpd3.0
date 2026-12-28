// Vercel runs this for every branch. Only the live site may change the
// database. Previews can share its address, so they never migrate, unless the
// branch has its own test database and says so with TEST_DATABASE=yes.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const run = (cmd) => execSync(cmd, { stdio: "inherit" });

run("npx prisma generate");
if (process.env.VERCEL_ENV === "production" || process.env.TEST_DATABASE === "yes") run("npx prisma migrate deploy");
else {
  console.log("Not the live site: migrations skipped. State of the database:");
  // Only reads. It exits with an error when something is waiting; that's fine.
  try {
    run("npx prisma migrate status");
  } catch {}
}
run("npm run build:web");

// The picture shown when a link is shared needs the site's full address.
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
const site = process.env.PUBLIC_URL?.replace(/\/$/, "") ?? (host ? `https://${host}` : "");
writeFileSync("dist/index.html", readFileSync("dist/index.html", "utf8").replaceAll("%SITE%", site));
