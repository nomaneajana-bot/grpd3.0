import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import type { Me } from "@/shared/types";

import { api, loadToken, post, saveToken, setSignedOutHandler } from "./api";

type Session = {
  /** False until we know whether someone is signed in */
  ready: boolean;
  me: Me | null;
  /** True when the server can send emails */
  emails: boolean;
  /** Set when the first check could not reach the server */
  offline: boolean;
  retry: () => void;
  signIn: (s: { token: string; me: Me }) => Promise<void>;
  signOut: () => Promise<void>;
  setMe: (me: Me) => void;
  forget: () => Promise<void>;
};

const Ctx = createContext<Session>(null as unknown as Session);
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [emails, setEmails] = useState(false);

  const forget = useCallback(async () => {
    setMe(null);
    await saveToken(null);
  }, []);

  const start = useCallback(async () => {
    setOffline(false);
    const token = await loadToken();
    const [cfg, who] = await Promise.allSettled([
      api<{ emails: boolean }>("GET", "config"),
      token ? api<Me>("GET", "me") : Promise.resolve(null),
    ]);
    if (cfg.status === "fulfilled") setEmails(cfg.value.emails);
    if (who.status === "fulfilled") setMe(who.value);
    // A 401 already cleared the token. Anything else means we can't tell yet.
    else if ((who.reason as { code?: string }).code !== "UNAUTHORIZED") setOffline(true);
    setReady(true);
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => void forget());
    void start();
  }, [forget, start]);

  const value = useMemo<Session>(
    () => ({
      ready,
      me,
      emails,
      offline,
      retry: () => {
        setReady(false);
        void start();
      },
      async signIn(s) {
        await saveToken(s.token);
        setMe(s.me);
      },
      async signOut() {
        await post("auth/logout").catch(() => {});
        await forget();
      },
      setMe,
      forget,
    }),
    [ready, me, emails, offline, start, forget],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
