import type { VercelRequest, VercelResponse } from "@vercel/node";

import { route } from "../../server/router";

/** Vercel gives Node-style objects; the router speaks standard Request/Response. */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
  }
  const proto = headers.get("x-forwarded-proto") ?? "https";
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  let body: string | undefined;
  if (hasBody) {
    try {
      body = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
    } catch {
      body = "x"; // req.body throws on broken JSON; let the router answer 400.
    }
    headers.delete("content-length");
  }
  const out = await route(
    new Request(new URL(req.url ?? "/", `${proto}://${req.headers.host ?? "localhost"}`), {
      method: req.method,
      headers,
      body,
    }),
  );
  res.status(out.status);
  out.headers.forEach((v, k) => res.setHeader(k, v));
  res.send(await out.text());
}
