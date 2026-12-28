import type { ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { Button, copy, Sheet, T, useToast } from "./ui";

export function ShareSheet({ open, onClose, title, message, more }: { open: boolean; onClose: () => void; title: string; message: string; more?: ReactNode }) {
  const toast = useToast();
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <View style={s.message}>
        <T selectable>{message}</T>
      </View>
      <Button look="sun" label="Envoyer sur WhatsApp" onPress={() => void Linking.openURL(`https://wa.me/?text=${encodeURIComponent(message)}`)} />
      <Button
        look="plain"
        label="Copier le message"
        onPress={async () => {
          const ok = await copy(message);
          onClose();
          toast(ok ? "Message copié" : "Copie impossible. Sélectionne le texte à la main.");
        }}
      />
      {more}
    </Sheet>
  );
}

const s = StyleSheet.create({
  message: { backgroundColor: "#dcf8c6", borderRadius: 18, borderBottomRightRadius: 4, paddingVertical: 13, paddingHorizontal: 15 },
});
