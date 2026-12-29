import { Link, type Href } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Scene } from "./Scene";
import { C } from "./theme";
import { goBack, Page, Round, T } from "./ui";

/** Only addresses inside the app, so a link can't send someone elsewhere */
export const safeNext = (next: unknown): Href =>
  typeof next === "string" && /^\/(?![/\\])/.test(next) ? (next as Href) : "/";

export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <Page title={title}>
      <View style={s.top}>
        <Scene kind="corniche" height={230 + inset.top} runners={3} arrive />
        <View style={[StyleSheet.absoluteFill, { paddingTop: Math.max(16, inset.top), paddingHorizontal: 18 }]}>
          <Round label="Retour" icon="back" onPress={() => goBack()} />
        </View>
      </View>
      <View style={{ paddingHorizontal: 18, paddingTop: 28 }}>
        <T v="h1">{title}</T>
        {children}
      </View>
    </Page>
  );
}

export const TextLink = ({ href, children, replace }: { href: Href; children: string; replace?: boolean }) => (
  <Link href={href} replace={replace} style={s.link}>
    <T v="bold" style={{ textDecorationLine: "underline" }}>
      {children}
    </T>
  </Link>
);

const s = StyleSheet.create({
  top: { overflow: "hidden", borderBottomLeftRadius: 36, borderBottomRightRadius: 36, backgroundColor: C.pink, boxShadow: `0 7px 0 ${C.pinkDark}` },
  link: { paddingVertical: 12, textAlign: "center" },
});
