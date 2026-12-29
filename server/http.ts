import { z } from "zod";

import { userIdFromToken } from "./auth";

// Any field check without its own message answers in French too.
z.setErrorMap(() => ({ message: "Vérifie les champs." }));

/** Throw this anywhere in a route to answer with a clean French error. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) =>
  new ApiError(404, "NOT_FOUND", `${what} introuvable.`);
export const forbidden = (message = "Tu n’as pas le droit de faire ça.") =>
  new ApiError(403, "FORBIDDEN", message);

export type Ctx = {
  req: Request;
  params: string[];
  query: URLSearchParams;
  ip: string;
  /** Address of the site, used in links sent by email */
  origin: string;
  token: string | null;
  /** The signed-in person, or null */
  viewer(): Promise<string | null>;
  /** The signed-in person, or a 401 */
  user(): Promise<string>;
  body<T extends z.ZodTypeAny>(schema: T): Promise<z.infer<T>>;
};

export type Handler = (c: Ctx) => Promise<unknown>;

export function makeCtx(req: Request, params: string[]): Ctx {
  const url = new URL(req.url);
  const token =
    req.headers.get("authorization")?.match(/^Bearer (\S+)$/)?.[1] ?? null;
  let viewer: Promise<string | null> | undefined;
  const c: Ctx = {
    req,
    params,
    query: url.searchParams,
    // Vercel sets x-real-ip itself, so a caller can't choose it.
    ip: req.headers.get("x-real-ip") ?? "local",
    origin: process.env.PUBLIC_URL?.replace(/\/$/, "") ?? url.origin,
    token,
    viewer: () => (viewer ??= token ? userIdFromToken(token) : Promise.resolve(null)),
    async user() {
      const id = await c.viewer();
      if (!id) throw new ApiError(401, "UNAUTHORIZED", "Connecte-toi pour continuer.");
      return id;
    },
    async body(schema) {
      let json: unknown;
      try {
        json = await req.json();
      } catch {
        throw new ApiError(400, "INVALID", "La demande est mal formée.");
      }
      const parsed = schema.safeParse(json);
      if (!parsed.success) {
        throw new ApiError(
          400,
          "INVALID",
          parsed.error.errors[0].message,
        );
      }
      return parsed.data;
    },
  };
  return c;
}
