import React, { useState } from "react";
import {
  Alert,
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
import pages from "./pages.json";
const origin = "https://omniqora.itechlounge.co.uk";
async function open(path) {
  if (!pages.some((row) => row[2] === path)) return;
  try {
    await Linking.openURL(origin + path);
  } catch {
    Alert.alert("Unable to open workspace", "Check your browser and internet connection.");
  }
}
export default function App() {
  const [search, set] = useState(""),
    [health, report] = useState(""),
    [busy, wait] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const columns = width / fontScale >= 720 ? 2 : 1;
  const rows = pages.filter((row) =>
    row.join(" ").toLowerCase().includes(search.trim().toLowerCase()),
  );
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
          " storage connections · " +
          receivers +
          " receivers responding. Cached service check only.",
      );
    } catch {
      report("Education check unavailable. Please retry.");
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
                <Text accessibilityRole="header" style={s.logo}>
                  OmniQora
                </Text>
                <Text style={s.copy}>
                  Workspace links open in your browser. Sign in there to access your company.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={check}
                  style={s.control}
                >
                  <Text style={{ color: "#95f4ec", fontWeight: "700" }}>
                    {busy ? "Checking…" : "Check education service"}
                  </Text>
                </Pressable>
                {!!health && (
                  <Text accessibilityLiveRegion="polite" style={s.copy}>
                    {health}
                  </Text>
                )}
              </View>
              <TextInput
                accessibilityLabel="Search divisions"
                placeholder="Search divisions"
                placeholderTextColor="#555977"
                value={search}
                onChangeText={set}
                style={s.field}
              />
            </View>
          }
          ListEmptyComponent={<Text>No matching division. Try a shorter search.</Text>}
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
  header: { backgroundColor: "#181940", borderRadius: 22, padding: 22 },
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
