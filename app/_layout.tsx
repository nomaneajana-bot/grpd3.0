import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SessionProvider, useSession } from "@/src/session";
import { C, FONTS, WIDTH } from "@/src/theme";
import { Failed, ToastProvider } from "@/src/ui";

function Screens() {
  const { ready, offline, retry } = useSession();
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.pink }} />;
  if (offline) {
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 18 }}>
        <Failed error={{ code: "OFFLINE", message: "Vérifie ta connexion puis réessaie." }} retry={retry} />
      </View>
    );
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.ground } }} />;
}

export default function Layout() {
  const [loaded, failed] = useFonts(FONTS);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <View style={{ flex: 1, backgroundColor: C.ground, alignItems: "center" }}>
        <View style={{ flex: 1, width: "100%", maxWidth: WIDTH }}>
          <SessionProvider>
            <ToastProvider>{loaded || failed ? <Screens /> : null}</ToastProvider>
          </SessionProvider>
        </View>
      </View>
    </SafeAreaProvider>
  );
}
