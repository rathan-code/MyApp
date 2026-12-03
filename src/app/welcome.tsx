import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { StyleSheet, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, LinkButton, Screen, Segmented, Text } from "@/components/ui";
import { Colors, font } from "@/constants/theme";
import { LANGS, ROLE_KEY, markWelcomeSeen, setLang, useLang } from "@/lib/i18n";
import type { AppRole } from "@/lib/types";

/** First screen for everyone: pick who you are and the language */
export default function Welcome() {
  markWelcomeSeen();
  const insets = useSafeAreaInsets();
  const [lang, t] = useLang();

  function start(role: AppRole) {
    AsyncStorage.setItem(ROLE_KEY, role).catch(() => {});
    router.push("/sign-in");
  }

  return (
    <View
      style={{
        flex: 1,
        paddingTop: insets.top,
        backgroundColor: Colors.background,
      }}
    >
      <Screen gap={10}>
        <View style={{ marginTop: 14 }}>
          <RNText style={[font("800"), styles.brand]}>
            Studio<RNText style={{ color: Colors.coral }}>Pass</RNText>
          </RNText>
          <Text muted style={{ marginTop: 2 }}>
            {t("tagline")}
          </Text>
        </View>

        <LedgerArt />

        <Button title={t("iRun")} onPress={() => start("owner")} />
        <Button
          title={t("iStudent")}
          kind="outline"
          onPress={() => start("student")}
        />
        <Button
          title={t("iParent")}
          kind="outline"
          onPress={() => start("parent")}
        />

        <View style={{ marginTop: 6 }}>
          <Segmented options={LANGS} value={lang} onChange={setLang} />
        </View>
        <View style={{ alignItems: "center", marginTop: 8 }}>
          <LinkButton
            title={t("haveAccount")}
            onPress={() => router.push("/sign-in")}
          />
        </View>
      </Screen>
    </View>
  );
}

/** An open fee book: two pages with ruled lines, one entry highlighted and one in coral */
function LedgerArt() {
  const line = (w: number, color = "#C9E6DD") => (
    <View
      style={{ height: 6, width: w, borderRadius: 3, backgroundColor: color }}
    />
  );
  return (
    <View
      style={styles.book}
      accessible
      accessibilityLabel="An open fee book"
      accessibilityRole="image"
    >
      <View style={styles.page}>
        {line(80)}
        {line(60)}
        {line(70, Colors.yellow)}
        {line(50)}
      </View>
      <View style={styles.page}>
        {line(84)}
        {line(50, Colors.coral)}
        {line(74)}
        {line(62)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  brand: { fontSize: 28, letterSpacing: -0.6, color: Colors.text },
  book: {
    height: 160,
    borderRadius: 18,
    backgroundColor: Colors.accent,
    marginVertical: 14,
    flexDirection: "row",
    gap: 10,
    padding: 22,
  },
  page: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 14,
    gap: 10,
  },
});
