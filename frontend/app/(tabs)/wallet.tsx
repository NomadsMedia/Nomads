import React, { useCallback, useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { apiFetch } from "@/src/api/client";
import { useAuth } from "@/src/context/AuthContext";
import { colors, spacing, radius, font, shadow } from "@/src/theme/theme";

type Country = { code: string; name: string; flag: string; dial_code: string; rate: number };
type Pkg = { id: string; amount: number; label: string; bonus: number; credits: number };

const ORIGIN = process.env.EXPO_PUBLIC_BACKEND_URL as string;

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const params = useLocalSearchParams<{ session_id?: string }>();

  const [countries, setCountries] = useState<Country[]>([]);
  const [packages, setPackages] = useState<Pkg[]>([]);
  const [query, setQuery] = useState("");
  const [busyPkg, setBusyPkg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, p] = await Promise.all([
        apiFetch<{ countries: Country[] }>("/rates"),
        apiFetch<{ packages: Pkg[] }>("/packages"),
      ]);
      setCountries(r.countries);
      setPackages(p.packages);
      await refreshUser();
    } catch {}
  }, [refreshUser]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const pollStatus = useCallback(
    async (sessionId: string) => {
      setStatusMsg("Confirming payment…");
      for (let i = 0; i < 8; i++) {
        try {
          const res = await apiFetch<{ payment_status: string; balance: number }>(
            `/payments/status/${sessionId}`
          );
          if (res.payment_status === "paid") {
            await refreshUser();
            setStatusMsg("Credits added! 🎉");
            setTimeout(() => setStatusMsg(null), 2500);
            return;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 1500));
      }
      setStatusMsg("Payment pending. Pull to refresh later.");
      setTimeout(() => setStatusMsg(null), 3000);
    },
    [refreshUser]
  );

  // Web return with session_id in URL
  useEffect(() => {
    if (params.session_id) {
      pollStatus(String(params.session_id));
      router.setParams({ session_id: undefined } as any);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.session_id]);

  const buy = async (pkg: Pkg) => {
    setBusyPkg(pkg.id);
    setStatusMsg(null);
    try {
      const data = await apiFetch<{ url: string; session_id: string }>("/payments/checkout", {
        method: "POST",
        body: { package_id: pkg.id, origin_url: ORIGIN },
      });
      if (Platform.OS === "web") {
        window.location.href = data.url;
        return;
      }
      await WebBrowser.openBrowserAsync(data.url);
      await pollStatus(data.session_id);
    } catch (e: any) {
      setStatusMsg(e?.status === 503 ? "Payments not set up yet." : e?.message || "Could not start payment.");
      setTimeout(() => setStatusMsg(null), 3500);
    } finally {
      setBusyPkg(null);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter((c) => c.name.toLowerCase().includes(q) || c.dial_code.includes(q));
  }, [query, countries]);

  const Header = (
    <View>
      <Text style={styles.headerTitle}>Wallet</Text>

      <LinearGradient
        colors={[colors.brandPrimary, colors.brand]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.balanceCard}
      >
        <Text style={styles.balanceLabel}>Available balance</Text>
        <Text testID="wallet-balance" style={styles.balanceValue}>
          ${(user?.wallet_balance ?? 0).toFixed(2)}
        </Text>
        <Text style={styles.balanceHint}>Use credits to call any country below.</Text>
      </LinearGradient>

      {statusMsg && (
        <View style={styles.statusPill} testID="wallet-status">
          <Text style={styles.statusText}>{statusMsg}</Text>
        </View>
      )}

      <Text style={styles.sectionTitle}>Add credits</Text>
      <View style={styles.methodsRow} testID="payment-methods">
        <Ionicons name="card" size={18} color={colors.onSurfaceSecondary} />
        <Text style={styles.methodsText}>Card · Mastercard · Google Pay · iDEAL · PayPal</Text>
      </View>
      <View style={styles.pkgGrid}>
        {packages.map((p) => (
          <Pressable
            key={p.id}
            testID={`buy-package-${p.id}`}
            style={({ pressed }) => [styles.pkgCard, pressed && { opacity: 0.85 }]}
            onPress={() => buy(p)}
            disabled={!!busyPkg}
          >
            {busyPkg === p.id ? (
              <ActivityIndicator color={colors.brandPrimary} />
            ) : (
              <>
                <Text style={styles.pkgCredits}>${p.credits.toFixed(2)}</Text>
                <Text style={styles.pkgLabel}>{p.label}</Text>
                {p.bonus > 0 && <Text style={styles.pkgBonus}>+${p.bonus.toFixed(2)} bonus</Text>}
                <View style={styles.pkgPrice}>
                  <Text style={styles.pkgPriceText}>Pay €{p.amount.toFixed(2)}</Text>
                </View>
              </>
            )}
          </Pressable>
        ))}
      </View>

      <Text style={styles.sectionTitle}>Calling rates</Text>
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.onSurfaceTertiary} />
        <TextInput
          testID="rates-search-input"
          value={query}
          onChangeText={setQuery}
          placeholder="Search country"
          placeholderTextColor={colors.onSurfaceTertiary}
          style={styles.searchInput}
        />
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm }]} testID="wallet-screen">
      <FlatList
        data={filtered}
        keyExtractor={(c) => c.code}
        ListHeaderComponent={Header}
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: insets.bottom + 100 }}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        renderItem={({ item }) => (
          <View style={styles.rateRow} testID={`rate-row-${item.code}`}>
            <Text style={styles.flag}>{item.flag}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.rateName}>{item.name}</Text>
              <Text style={styles.rateDial}>{item.dial_code}</Text>
            </View>
            <Text style={styles.rateValue}>${item.rate.toFixed(2)}/min</Text>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  headerTitle: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface, marginBottom: spacing.md },
  balanceCard: {
    borderRadius: radius.lg,
    padding: spacing.xl,
    ...shadow.card,
  },
  balanceLabel: { color: "rgba(255,255,255,0.8)", fontSize: font.base, fontWeight: "600" },
  balanceValue: { color: "#fff", fontSize: 44, fontWeight: "800", marginTop: spacing.xs },
  balanceHint: { color: "rgba(255,255,255,0.85)", fontSize: font.base, marginTop: spacing.sm },
  statusPill: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
  },
  statusText: { color: colors.brandPrimary, fontWeight: "600", textAlign: "center" },
  sectionTitle: {
    fontSize: font.xl,
    fontWeight: "700",
    color: colors.onSurface,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  methodsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
  },
  methodsText: { fontSize: font.base, color: colors.onSurfaceSecondary, fontWeight: "600" },
  pkgGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  pkgCard: {
    width: "47%",
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.lg,
    minHeight: 120,
    justifyContent: "center",
  },
  pkgCredits: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface },
  pkgLabel: { fontSize: font.base, color: colors.onSurfaceTertiary, fontWeight: "600", marginTop: 2 },
  pkgBonus: { fontSize: font.sm, color: colors.success, fontWeight: "700", marginTop: 2 },
  pkgPrice: {
    marginTop: spacing.md,
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.sm,
    paddingVertical: spacing.sm,
    alignItems: "center",
  },
  pkgPriceText: { color: colors.onBrandPrimary, fontWeight: "700", fontSize: font.base },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
    marginBottom: spacing.sm,
  },
  searchInput: { flex: 1, fontSize: font.lg, color: colors.onSurface },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider },
  rateRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md },
  flag: { fontSize: 26 },
  rateName: { fontSize: font.lg, fontWeight: "600", color: colors.onSurface },
  rateDial: { fontSize: font.base, color: colors.onSurfaceTertiary, marginTop: 2 },
  rateValue: { fontSize: font.base, color: colors.brandPrimary, fontWeight: "700" },
});
