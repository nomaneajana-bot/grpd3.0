import { View } from "react-native";

import { goBack, Header, Page, Section, T } from "./ui";

const CONTACT = process.env.EXPO_PUBLIC_CONTACT_EMAIL;

export function Legal({ title, parts }: { title: string; parts: [string, string[]][] }) {
  const all = CONTACT ? [...parts, ["Nous écrire", [CONTACT]] as [string, string[]]] : parts;
  return (
    <Page title={title}>
      <Header title={title} onClose={() => goBack()} />
      <View style={{ paddingHorizontal: 18 }}>
        <T v="small" style={{ marginTop: 6 }}>
          Mis à jour le 28 décembre 2026
        </T>
        {all.map(([h, lines]) => (
          <Section key={h} title={h}>
            {lines.map((l) => (
              <T key={l} style={{ marginBottom: 10, lineHeight: 24 }}>
                {l}
              </T>
            ))}
          </Section>
        ))}
      </View>
    </Page>
  );
}
