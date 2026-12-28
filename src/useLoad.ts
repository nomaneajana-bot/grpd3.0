import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { ApiFailure, api, messageOf } from "./api";
import { useSession } from "./session";

export type Failure = { code: string; message: string };

/**
 * Reads `path` each time the screen comes into view, so counts are fresh, and
 * again when the account changes. What is on screen stays while it reloads.
 */
export function useLoad<T>(path: string | null) {
  const { me } = useSession();
  const key = `${me?.id ?? ""} ${path ?? ""}`;
  const [state, setState] = useState<{ key: string; data?: T; error?: Failure }>({ key });
  const turn = useRef(0);

  const reload = useCallback(async () => {
    if (!path) return;
    const mine = ++turn.current;
    try {
      const data = await api<T>("GET", path);
      if (mine === turn.current) setState({ key, data });
    } catch (e) {
      const error = { code: e instanceof ApiFailure ? e.code : "SERVER", message: messageOf(e) };
      if (mine === turn.current) {
        setState((s) => ({ key, data: s.key === key && error.code === "OFFLINE" ? s.data : undefined, error }));
      }
    }
  }, [path, key]);

  useFocusEffect(
    useCallback(() => {
      void reload();
      return () => void turn.current++;
    }, [reload]),
  );

  const setData = useCallback(
    (data: T) => {
      turn.current++;
      setState({ key, data });
    },
    [key],
  );
  const now = state.key === key ? state : { data: undefined, error: undefined };
  return { data: now.data, error: now.error, reload, setData };
}
