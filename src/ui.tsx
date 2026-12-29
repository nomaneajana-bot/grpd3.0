import * as Clipboard from "expo-clipboard";
import { router, useFocusEffect, type Href } from "expo-router";
import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import { messageOf } from "./api";
import { ICONS, type IconName } from "./icons";
import { Scene } from "./Scene";
import type { Cover } from "@/shared/types";

import { C, colorOf, F, FACES, WIDTH } from "./theme";
import type { Failure } from "./useLoad";

/** Web only: names an animation declared in public/index.html */
export const anim = (name: string) => ({ dataSet: { anim: name } }) as object;

/* ---------- text ---------- */

const TYPE = StyleSheet.create({
  body: { fontFamily: F.medium, fontSize: 16, lineHeight: 22 },
  soft: { fontFamily: F.medium, fontSize: 16, lineHeight: 22, color: C.inkSoft },
  small: { fontFamily: F.medium, fontSize: 14, lineHeight: 19, color: C.inkSoft },
  bold: { fontFamily: F.bold, fontSize: 16, lineHeight: 20 },
  heavy: { fontFamily: F.heavy, fontSize: 17, lineHeight: 21 },
  hero: { fontFamily: F.title, fontSize: 42, lineHeight: 44, letterSpacing: -1 },
  h1: { fontFamily: F.title, fontSize: 33, lineHeight: 35, letterSpacing: -0.8 },
  h2: { fontFamily: F.title, fontSize: 22, lineHeight: 24, letterSpacing: -0.5 },
  number: { fontFamily: F.bib, fontSize: 28, lineHeight: 30 },
});
const LEVEL: Partial<Record<keyof typeof TYPE, number>> = { hero: 1, h1: 1, h2: 2 };

export function T({ v = "body", style, level, ...p }: TextProps & { v?: keyof typeof TYPE; level?: number }) {
  const l = level ?? LEVEL[v];
  const heading = l ? ({ role: "heading", "aria-level": l } as object) : null;
  return <Text {...heading} {...p} style={[{ color: C.ink }, TYPE[v], style]} />;
}

export const Logo = ({ size = 24 }: { size?: number }) => (
  <Text style={{ fontFamily: F.logo, fontSize: size, letterSpacing: -1, color: C.white }}>grpd</Text>
);

export const Icon = ({ name, size = 22, color = C.ink, width = 2.3 }: { name: IconName; size?: number; color?: string; width?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
    <Path d={ICONS[name]} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const MARKS = /(https?:\/\/[^\s<>]+)|\*{1,2}([^*\n]+)\*{1,2}/g;

/** Text a coach typed: *bold*, as on WhatsApp, and links that open */
export function Rich({ children }: { children: string }) {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of children.matchAll(MARKS)) {
    out.push(children.slice(at, m.index));
    const url = m[1];
    out.push(
      url ? (
        <Text key={m.index} role="link" onPress={() => void Linking.openURL(url)} style={{ fontFamily: F.bold, color: C.pink, textDecorationLine: "underline" }}>
          {url.replace(/^https?:\/\/(www\.)?/, "")}
        </Text>
      ) : (
        <Text key={m.index} style={{ fontFamily: F.bold }}>
          {m[2]}
        </Text>
      ),
    );
    at = m.index + m[0].length;
  }
  out.push(children.slice(at));
  return <T selectable>{out}</T>;
}

/* ---------- buttons ---------- */

const LOOK = {
  pink: { bg: C.pink, fg: C.white, edge: C.pinkDark },
  sun: { bg: C.sun, fg: C.ink, edge: C.sunDark },
  plain: { bg: C.white, fg: C.ink, edge: C.line },
  ghost: { bg: "transparent", fg: C.white, edge: "transparent" },
};

export function Button({
  label,
  look = "pink",
  icon,
  busy,
  small,
  onPress,
  style,
}: {
  label: string;
  look?: keyof typeof LOOK;
  icon?: IconName;
  busy?: boolean;
  small?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const k = LOOK[look];
  return (
    <Pressable
      role="button"
      aria-busy={busy}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        small && { minHeight: 50, paddingHorizontal: 12 },
        { backgroundColor: k.bg, boxShadow: `0 ${pressed ? 1 : 5}px 0 ${k.edge}` },
        look === "plain" && { borderWidth: 2, borderColor: C.line },
        look === "ghost" && { borderWidth: 2, borderColor: "rgba(255,255,255,.65)" },
        pressed && { transform: [{ translateY: 4 }] },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={k.fg} aria-label={label} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={k.fg} /> : null}
          <T v="heavy" style={{ color: k.fg, textAlign: "center" }}>
            {label}
          </T>
        </>
      )}
    </Pressable>
  );
}

export const LinkButton = ({ label, onPress, color = C.ink }: { label: string; onPress: () => void; color?: string }) => (
  <Pressable role="button" onPress={onPress} style={s.link}>
    <T v="bold" style={{ color, textDecorationLine: "underline", textAlign: "center" }}>
      {label}
    </T>
  </Pressable>
);

export const Round = ({ label, icon, onPress, text }: { label: string; icon?: IconName; text?: string; onPress: () => void }) => (
  <Pressable role="button" aria-label={label} onPress={onPress} style={s.round}>
    {icon ? <Icon name={icon} /> : <T v="heavy">{text}</T>}
  </Pressable>
);

/** Back where they came from, or home when the page was opened from a link */
export const goBack = (fallback: Href = "/") => (router.canGoBack() ? router.back() : router.replace(fallback));

export function Chip({ label, on, color, onPress }: { label: string; on: boolean; color?: string; onPress: () => void }) {
  return (
    <Pressable
      role="button"
      aria-pressed={on}
      onPress={onPress}
      style={[s.chip, on && { backgroundColor: color ?? C.ink, borderColor: color ?? C.ink }]}
    >
      <T v="bold" style={on && !color ? { color: C.white } : null}>
        {label}
      </T>
    </Pressable>
  );
}

/* ---------- people and groups ---------- */

export function Avatar({ name, i = 0, size = 40, style }: { name: string; i?: number; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      aria-hidden
      style={[s.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: FACES[i % FACES.length] }, style]}
    >
      <T v="heavy" style={{ fontSize: size * 0.4 }}>
        {(name.trim()[0] ?? "?").toUpperCase()}
      </T>
    </View>
  );
}

export const GroupTag = ({ group, size = 30 }: { group: string; size?: number }) => (
  <View style={[s.center, { minWidth: size, height: size, borderRadius: size / 3, paddingHorizontal: group.length > 1 ? size / 5 : 0, backgroundColor: colorOf(group) }]}>
    <T v="heavy" style={{ fontSize: size * 0.52, lineHeight: size * 0.7 }}>
      {group}
    </T>
  </View>
);

/* ---------- blocks ---------- */

export const Section = ({ title, children, style }: { title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ marginTop: 28 }, style]}>
    {title ? (
      <T v="h2" style={{ marginBottom: 12 }}>
        {title}
      </T>
    ) : null}
    {children}
  </View>
);

export const Panel = ({ children }: { children: ReactNode }) => <View style={s.panel}>{children}</View>;

export function Row({
  icon,
  left,
  title,
  note,
  right,
  first,
  onPress,
  link,
}: {
  icon?: IconName;
  left?: ReactNode;
  title: string;
  note?: string;
  right?: ReactNode;
  first?: boolean;
  onPress?: () => void;
  link?: boolean;
}) {
  const inside = (
    <>
      {icon ? (
        <View style={[s.center, s.box]}>
          <Icon name={icon} />
        </View>
      ) : (
        left
      )}
      <View style={{ flex: 1 }}>
        <T v="bold">{title}</T>
        {note ? <T v="small">{note}</T> : null}
      </View>
      {right}
      {link ? <Icon name="go" /> : null}
    </>
  );
  const style = [s.row, !first && s.rowLine];
  return onPress ? (
    <Pressable role="button" onPress={onPress} style={style}>
      {inside}
    </Pressable>
  ) : (
    <View style={style}>{inside}</View>
  );
}

export const Notice = ({ children }: { children: string }) => (
  <View style={s.notice} role="status">
    <T v="bold" style={{ color: C.white }}>
      {children}
    </T>
  </View>
);

export function Empty({ kind, title, text, action }: { kind: Cover; title: string; text: string; action?: ReactNode }) {
  return (
    <View style={s.empty}>
      <Scene kind={kind} height={170} runners={1} />
      <View style={{ padding: 20, gap: 6 }}>
        <T v="h2" style={{ textAlign: "center" }}>
          {title}
        </T>
        <T v="soft" style={{ textAlign: "center" }}>
          {text}
        </T>
        {action ? <View style={{ marginTop: 12, marginBottom: 4 }}>{action}</View> : null}
      </View>
    </View>
  );
}

export const Loading = () => (
  <View style={{ paddingVertical: 60 }}>
    <ActivityIndicator size="large" color={C.pink} aria-label="Chargement" />
  </View>
);

export const Failed = ({ error, retry }: { error: Failure; retry: () => void }) => (
  <Empty
    kind="marina"
    title={error.code === "OFFLINE" ? "Pas de réseau" : error.code === "NOT_FOUND" ? "Introuvable" : "Ça n’a pas marché"}
    text={error.message}
    action={
      error.code === "NOT_FOUND" ? (
        <Button label="Voir les sorties" onPress={() => router.replace("/")} />
      ) : (
        <Button label="Réessayer" onPress={retry} />
      )
    }
  />
);

/* ---------- form fields ---------- */

export const Label = ({ children }: { children: string }) => (
  <T v="heavy" style={{ marginBottom: 8, fontSize: 16 }}>
    {children}
  </T>
);
export const ErrorText = ({ children }: { children?: string | null }) =>
  children ? (
    <T v="bold" role="alert" style={{ color: C.error, marginTop: 8 }}>
      {children}
    </T>
  ) : null;

export const Field = forwardRef<TextInput, TextInputProps & { label: string; error?: string | null; hint?: string }>(
  function Field({ label, error, hint, style, ...p }, ref) {
    const [on, setOn] = useState(false);
    return (
      <View style={{ marginTop: 20 }}>
        <Label>{label}</Label>
        <TextInput
          ref={ref}
          aria-label={label}
          placeholderTextColor="#5f7a85"
          {...p}
          onFocus={(e) => {
            setOn(true);
            p.onFocus?.(e);
          }}
          onBlur={(e) => {
            setOn(false);
            p.onBlur?.(e);
          }}
          style={[s.input, on && { borderColor: C.pink }, error ? { borderColor: C.error } : null, style]}
        />
        {hint && !error ? (
          <T v="small" style={{ marginTop: 6 }}>
            {hint}
          </T>
        ) : null}
        <ErrorText>{error}</ErrorText>
      </View>
    );
  },
);

export const Choice = ({ label, children }: { label: string; children: ReactNode }) => (
  <View style={{ marginTop: 20 }} role="group" aria-label={label}>
    <Label>{label}</Label>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
  </View>
);

/* ---------- pages ---------- */

export function Page({
  title,
  children,
  bottom = 40,
  dock,
}: {
  title: string;
  children: ReactNode;
  bottom?: number;
  dock?: ReactNode;
}) {
  const inset = useSafeAreaInsets();
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === "web") document.title = title === "grpd" ? title : `${title} | grpd`;
    }, [title]),
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.ground }}>
      <ScrollView
        role="main"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: inset.bottom + (dock ? 130 : bottom) }}
      >
        {children}
      </ScrollView>
      {dock ? (
        <View style={[s.dock, { paddingBottom: Math.max(16, inset.bottom) }]}>{dock}</View>
      ) : null}
    </View>
  );
}

/** Room for the tab bar */
export const TABS = 130;

export function Header({ title, onClose, icon = "back" }: { title: string; onClose?: () => void; icon?: "back" | "close" }) {
  const inset = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: inset.top + 18, paddingHorizontal: 18, paddingBottom: 6 }}>
      {onClose && icon === "back" ? (
        <View style={{ marginBottom: 16 }}>
          <Round label="Retour" icon="back" onPress={onClose} />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <T v="h1" style={{ flex: 1 }}>
          {title}
        </T>
        {onClose && icon === "close" ? <Round label="Fermer" icon="close" onPress={onClose} /> : null}
      </View>
    </View>
  );
}

/* ---------- sheets and messages ---------- */

export function Sheet({ open, onClose, title, text, children }: { open: boolean; onClose: () => void; title: string; text?: string; children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} aria-label={title}>
      <View style={s.veil}>
        <Pressable aria-label="Fermer" role="button" tabIndex={-1} style={StyleSheet.absoluteFill} onPress={onClose} />
        <View {...anim("up")} style={[s.sheet, { paddingBottom: Math.max(24, inset.bottom) }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingTop: 24 }}>
            <T v="h2" style={{ fontSize: 26, lineHeight: 28 }}>
              {title}
            </T>
            {text ? (
              <T v="soft" style={{ marginTop: 8 }}>
                {text}
              </T>
            ) : null}
            <View style={{ gap: 14, marginTop: 18 }}>{children}</View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const ToastCtx = createContext<(m: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), 3200);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <View style={s.toastBox} role="status" aria-live="polite" pointerEvents="none">
        {msg ? (
          <View style={s.toast}>
            <T v="bold" style={{ color: C.white, textAlign: "center" }}>
              {msg}
            </T>
          </View>
        ) : null}
      </View>
    </ToastCtx.Provider>
  );
}

/** Runs an action once at a time and keeps its error for the screen */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (fn: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, run, setError };
}

export const copy = (text: string) =>
  Clipboard.setStringAsync(text).then(
    (ok) => ok !== false,
    () => false,
  );

const s = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  button: {
    minHeight: 56,
    paddingHorizontal: 22,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 12, alignSelf: "center" },
  round: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0 3px 0 rgba(6,43,58,.25)",
  },
  chip: {
    minHeight: 46,
    paddingHorizontal: 15,
    borderRadius: 15,
    borderWidth: 2.5,
    borderColor: C.line,
    backgroundColor: C.white,
    justifyContent: "center",
  },
  box: { width: 44, height: 44, borderRadius: 14, backgroundColor: C.well },
  panel: { backgroundColor: C.white, borderRadius: 24, paddingVertical: 6, paddingHorizontal: 16, boxShadow: `0 4px 0 ${C.line}` },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10 },
  rowLine: { borderTopWidth: 2, borderTopColor: C.well },
  notice: { backgroundColor: C.ink, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, marginTop: 16 },
  empty: { backgroundColor: C.white, borderRadius: 28, overflow: "hidden", boxShadow: `0 5px 0 ${C.line}` },
  input: {
    minHeight: 56,
    borderRadius: 17,
    borderWidth: 2.5,
    borderColor: C.line,
    backgroundColor: C.white,
    paddingHorizontal: 15,
    fontFamily: F.bold,
    fontSize: 16,
    color: C.ink,
  } as TextStyle,
  dock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 14,
    paddingHorizontal: 16,
    backgroundColor: C.ground,
    borderTopWidth: 2,
    borderTopColor: C.line,
  },
  veil: { flex: 1, backgroundColor: "rgba(6,43,58,.6)", justifyContent: "flex-end", alignItems: "center" },
  sheet: {
    width: "100%",
    maxWidth: WIDTH,
    maxHeight: "92%",
    backgroundColor: C.white,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  toastBox: { position: "absolute", left: 0, right: 0, bottom: 118, alignItems: "center", paddingHorizontal: 18 },
  toast: { backgroundColor: C.ink, borderRadius: 16, paddingVertical: 13, paddingHorizontal: 18, maxWidth: 400 },
});
