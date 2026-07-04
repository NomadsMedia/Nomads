import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { apiFetch } from "@/src/api/client";
import CountryPicker, { Country } from "@/src/components/CountryPicker";
import { useAuth } from "@/src/context/AuthContext";
import { colors, spacing, radius, font, shadow } from "@/src/theme/theme";

const KEYS = [
  ["1", ""],
  ["2", "ABC"],
  ["3", "DEF"],
  ["4", "GHI"],
  ["5", "JKL"],
  ["6", "MNO"],
  ["7", "PQRS"],
  ["8", "TUV"],
  ["9", "WXYZ"],
  ["*", ""],
  ["0", "+"],
  ["#", ""],
];

export default function DialerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useAuth();
  const [countries, setCountries] = useState<Country[]>([]);
  const [country, setCountry] = useState<Country | null>(null);
  const [number, setNumber] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const loadRates = useCallback(async () => {
    try {
      const data = await apiFetch<{ countries: Country[] }>("/rates");
      setCountries(data.countries);
      setCountry(data.countries.find((c) => c.code === "US") || data.countries[0]);
    } catch {}
  }, []);

  useEffect(() => {
    loadRates();
  }, [loadRates]);

  const press = (k: string) => {
    Haptics.selectionAsync();
    setNumber((n) => n + k);
  };

  const backspace = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setNumber((n) => n.slice(0, -1));
  };

  const startCall = () => {
    if (!number || !country) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const fullNumber = `${country.dial_code}${number}`;
    router.push({
      pathname: "/call",
      params: {
        number: fullNumber,
        country_code: country.code,
        flag: country.flag,
        country_name: country.name,
        rate: String(country.rate),
      },
    });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm }]} testID="dialer-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Dialer</Text>
      </View>

      {user && !user.first_call_used && (
        <View style={styles.freeBanner} testID="first-call-free-banner">
          <Ionicons name="gift" size={16} color={colors.brandPrimary} />
          <Text style={styles.freeBannerText}>Your first call is free 🎉</Text>
        </View>
      )}

      {/* Country selector + number display */}
      <View style={styles.displayArea}>
        <Pressable
          testID="dialer-country-button"
          style={styles.countryChip}
          onPress={() => setPickerOpen(true)}
        >
          <Text style={styles.countryFlag}>{country?.flag ?? "🌐"}</Text>
          <Text style={styles.countryDial}>{country?.dial_code ?? "+"}</Text>
          <Ionicons name="chevron-down" size={16} color={colors.onSurfaceTertiary} />
        </Pressable>

        <Text
          testID="dialer-number-display"
          style={styles.number}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {number || "Enter number"}
        </Text>
        {country && !!number && (
          <Text style={styles.rateHint}>
            {country.name} · ${country.rate.toFixed(2)}/min
          </Text>
        )}
      </View>

      {/* Keypad */}
      <ScrollView
        contentContainerStyle={styles.keypad}
        scrollEnabled={false}
      >
        {KEYS.map(([k, letters]) => (
          <Pressable
            key={k}
            testID={`dial-key-${k}`}
            style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
            onPress={() => press(k)}
          >
            <Text style={styles.keyNum}>{k}</Text>
            {!!letters && <Text style={styles.keyLetters}>{letters}</Text>}
          </Pressable>
        ))}
      </ScrollView>

      {/* Call row */}
      <View style={[styles.callRow, { paddingBottom: insets.bottom + 96 }]}>
        <View style={styles.sideSlot} />
        <Pressable
          testID="dialer-call-button"
          style={({ pressed }) => [styles.callBtn, pressed && styles.pressed, !number && styles.callBtnDisabled]}
          onPress={startCall}
          disabled={!number}
        >
          <Ionicons name="call" size={30} color={colors.onBrandPrimary} />
        </Pressable>
        <View style={styles.sideSlot}>
          {!!number && (
            <Pressable testID="dialer-backspace" onPress={backspace} hitSlop={12} style={styles.backspace}>
              <Ionicons name="backspace-outline" size={26} color={colors.onSurfaceSecondary} />
            </Pressable>
          )}
        </View>
      </View>

      <CountryPicker
        visible={pickerOpen}
        countries={countries}
        showRate
        onSelect={(c) => {
          setCountry(c);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

const KEY_SIZE = 74;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.xl, marginBottom: spacing.sm },
  headerTitle: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface },
  freeBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.brandTertiary,
    marginHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  freeBannerText: { color: colors.brandPrimary, fontWeight: "700", fontSize: font.base },
  displayArea: { alignItems: "center", paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  countryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    marginBottom: spacing.md,
  },
  countryFlag: { fontSize: 20 },
  countryDial: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  number: {
    fontSize: 40,
    fontWeight: "700",
    color: colors.onSurface,
    letterSpacing: 1,
  },
  rateHint: { marginTop: spacing.xs, fontSize: font.base, color: colors.brandPrimary, fontWeight: "600" },
  keypad: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-evenly",
    alignItems: "center",
    paddingHorizontal: spacing.xl,
    rowGap: spacing.md,
  },
  key: {
    width: KEY_SIZE,
    height: KEY_SIZE,
    borderRadius: KEY_SIZE / 2,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  keyPressed: { backgroundColor: colors.surfaceTertiary, transform: [{ scale: 0.95 }] },
  keyNum: { fontSize: 30, fontWeight: "600", color: colors.onSurface, lineHeight: 34 },
  keyLetters: { fontSize: 10, letterSpacing: 1.5, color: colors.onSurfaceTertiary, fontWeight: "600" },
  callRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xxxl,
    paddingTop: spacing.md,
  },
  sideSlot: { width: 60, alignItems: "center", justifyContent: "center" },
  backspace: { padding: spacing.sm },
  callBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.card,
  },
  callBtnDisabled: { backgroundColor: colors.surfaceTertiary },
  pressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
});
