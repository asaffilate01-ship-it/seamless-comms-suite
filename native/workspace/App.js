import React, { useState } from "react";
import {
  Alert,
  Image,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import workflows from "./workflows.json";
import pages from "./pages.json";
const origin = "https://omniqora.itechlounge.co.uk";
async function open(path) {
  if (
    path !== "/auth" &&
    path !== "/" &&
    path !== "/pricing" &&
    !pages.some((row) => row[2] === path)
  )
    return;
  try {
    await Linking.openURL(origin + path);
  } catch {
    Alert.alert("Unable to open workspace", "Check your browser and internet connection.");
  }
}
export default function App() {
  const [tour, choose] = useState(0);
  const [language, languageTo] = useState("en");
  const workflow = workflows[tour];
  const [search, set] = useState(""),
    [health, report] = useState(""),
    [busy, wait] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale >= 720 ? 2 : 1;
  const de = language === "de";
  const rows = pages
    .filter((row) => row[2] !== "/app/tenant-factory")
    .map((row) => {
      const product = workflows.find((w) => w.path === row[2]);
      return product
        ? ["OmniQora " + product.labels[language], product.description[language], row[2]]
        : row;
    })
    .filter((row) => row.join(" ").toLowerCase().includes(search.trim().toLowerCase()));
  async function check() {
    if (busy) return;
    wait(true);
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(origin + "/api/education/v1", {
        signal: controller.signal,
        credentials: "omit",
      });
      if (!res.ok) throw Error();
      const { storage, receivers } = await res.json();
      if (
        ![storage, receivers].every((n) => Number.isInteger(n) && n >= 0 && n <= 10) ||
        receivers > storage
      )
        throw Error();
      report(
        storage +
          (de ? " Speicherverbindungen · " : " storage connections · ") +
          receivers +
          (de
            ? " Empfänger erreichbar. Gespeicherter Prüfstand."
            : " receivers responding. Cached service check only."),
      );
    } catch {
      report(
        de
          ? "Lerndienst nicht erreichbar. Bitte erneut versuchen."
          : "Education check unavailable. Please retry.",
      );
    } finally {
      clearTimeout(timer);
      wait(false);
    }
  }
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#f6f7fc" }}>
        <FlatList
          key={columns}
          numColumns={columns}
          data={rows}
          contentContainerStyle={{ padding: 16 }}
          keyExtractor={(item) => item[2]}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View>
              <View style={s.header}>
                <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap" }}>
                  <Image
                    source={require("./icon.png")}
                    style={{ width: 48, height: 48 }}
                    accessible={false}
                  />
                  <Text accessibilityRole="header" style={s.logo}>
                    Omni<Text style={{ color: "#38efda" }}>Qora</Text>
                  </Text>
                </View>
                <Text style={s.copy}>
                  {de ? "Ein Arbeitsbereich. Alle Teams." : "One workspace. Every team."}
                </Text>
                <Text style={s.copy}>
                  {de
                    ? "Ihre Daten öffnen sich nach der Anmeldung im Browser."
                    : "Your organisation’s records open in your signed-in browser."}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={check}
                  style={s.control}
                >
                  <Text style={{ color: "#95f4ec", fontWeight: "700" }}>
                    {de
                      ? busy
                        ? "Prüfung…"
                        : "Lerndienst prüfen"
                      : busy
                        ? "Checking…"
                        : "Check education service"}
                  </Text>
                </Pressable>
                {!!health && (
                  <Text accessibilityLiveRegion="polite" style={s.copy}>
                    {health}
                  </Text>
                )}
              </View>
              {!search && (
                <View style={s.preview}>
                  <Text accessibilityRole="header" style={s.title}>
                    {de ? "Abläufe" : "Workflow preview"}
                  </Text>
                  <View style={s.wrap}>
                    {["en", "de", "tr", "ar", "fr"].map((code) => (
                      <Pressable
                        key={code}
                        accessibilityRole="button"
                        accessibilityState={{ selected: language === code }}
                        onPress={() => languageTo(code)}
                        style={[s.option, language === code && s.active]}
                      >
                        <Text style={language === code ? s.on : s.ink}>{code.toUpperCase()}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={s.wrap}>
                    {workflows.map((row, i) => (
                      <Pressable
                        key={row.path}
                        accessibilityRole="button"
                        accessibilityState={{ selected: tour === i }}
                        style={[s.option, tour === i && s.active]}
                        onPress={() => choose(i)}
                      >
                        <Text style={tour === i ? s.on : s.ink}>{row.labels[language]}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <View accessibilityLiveRegion="polite">
                    <Text style={s.title}>{workflow.description[language]}</Text>
                    {workflow.steps[language].map((step, i) => (
                      <Text
                        key={step}
                        style={[s.step, { textAlign: language === "ar" ? "right" : "left" }]}
                      >
                        {i + 1} {step}
                      </Text>
                    ))}
                  </View>
                  <Pressable
                    style={[s.option, s.active]}
                    accessibilityRole="link"
                    onPress={() => open(workflow.path)}
                  >
                    <Text style={s.on}>
                      {de ? "Öffnen" : "Open"} · {workflow.labels[language]} ↗
                    </Text>
                  </Pressable>
                  <View style={s.wrap}>
                    {[
                      ["Website", "/"],
                      [de ? "Preise" : "Pricing", "/pricing"],
                      [de ? "Anmelden" : "Sign in", "/auth"],
                      [de ? "Arbeitsbereich" : "Workspace", "/app"],
                    ].map(([label, path]) => (
                      <Pressable
                        key={path}
                        accessibilityRole="link"
                        style={s.option}
                        onPress={() => open(path)}
                      >
                        <Text style={s.ink}>{label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}
              <TextInput
                accessibilityLabel={de ? "Produkte suchen" : "Search divisions"}
                placeholder={de ? "Produkte suchen" : "Search divisions"}
                placeholderTextColor="#555977"
                value={search}
                onChangeText={set}
                style={s.field}
              />
            </View>
          }
          ListEmptyComponent={
            <Text>
              {de
                ? "Keine Treffer. Bitte Suche kürzen."
                : "No matching division. Try a shorter search."}
            </Text>
          }
          renderItem={({ item: [name, detail, path] }) => (
            <Pressable
              accessibilityRole="link"
              onPress={() => open(path)}
              style={({ pressed }) => [s.row, pressed && { backgroundColor: "#e2e4ff" }]}
            >
              <Text style={s.title}>{name}</Text>
              <Text style={s.detail}>{detail}</Text>
            </Pressable>
          )}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 8 },
  preview: { backgroundColor: "white", padding: 16, borderRadius: 20, marginTop: 12 },
  option: {
    minHeight: 46,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "#edf1ff",
  },
  active: { backgroundColor: "#1645dc" },
  on: { color: "white", fontWeight: "600" },
  ink: { color: "#182954", fontWeight: "600" },
  step: { color: "#102046", marginVertical: 9, fontSize: 16 },
  header: { backgroundColor: "#0c1635", borderRadius: 22, padding: 22 },
  logo: { fontSize: 30, fontWeight: "700", color: "white" },
  copy: { color: "#e1e4ff", fontSize: 16, marginTop: 10 },
  control: { minHeight: 48, justifyContent: "center" },
  field: {
    backgroundColor: "white",
    borderRadius: 14,
    padding: 16,
    marginVertical: 14,
    fontSize: 17,
    color: "#181940",
  },
  row: { flex: 1, borderRadius: 14, margin: 4, padding: 17, backgroundColor: "white" },
  title: { fontWeight: "700", fontSize: 18, color: "#262362" },
  detail: { fontSize: 15, marginTop: 5, color: "#515572" },
});
