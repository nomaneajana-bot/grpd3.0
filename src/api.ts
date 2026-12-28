import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import type { ApiEnvelope } from "@/shared/types";

// A website always talks to its own server, so a preview never reaches the
// live one, whatever EXPO_PUBLIC_API_URL says. Phone builds need the URL.
const BASE = Platform.OS === "web" ? "" : (process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "") ?? "");
const KEY = "grpd.session";

let token: string | null = null;
let onSignedOut = () => {};

export const setSignedOutHandler = (fn: () => void) => (onSignedOut = fn);
export async function loadToken() {
  return (token = await AsyncStorage.getItem(KEY).catch(() => null));
}
export async function saveToken(t: string | null) {
  token = t;
  // Private browsing can refuse storage; the visit still works without it.
  await (t ? AsyncStorage.setItem(KEY, t) : AsyncStorage.removeItem(KEY)).catch(() => {});
}

export class ApiFailure extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const OFFLINE = "Pas de connexion. Vérifie ton réseau puis réessaie.";

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const sent = token;
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1/${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...(sent ? { authorization: `Bearer ${sent}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiFailure("OFFLINE", OFFLINE);
  }
  const json = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!json) throw new ApiFailure("SERVER", "Un souci de notre côté. Réessaie dans un instant.");
  if (json.ok) return json.data;
  if (json.error.code === "UNAUTHORIZED" && sent && sent === token) onSignedOut();
  throw new ApiFailure(json.error.code, json.error.message);
}

export const post = <T,>(path: string, body: unknown = {}) => api<T>("POST", path, body);

export const messageOf = (e: unknown) =>
  e instanceof ApiFailure ? e.message : "Un souci de notre côté. Réessaie dans un instant.";
