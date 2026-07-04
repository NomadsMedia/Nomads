import React, { useState } from "react";
import { View, Text, Pressable, StyleSheet, ScrollView, Modal, TextInput, Share } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { apiFetch } from "@/src/api/client";
import { colors, spacing, radius, font, shadow } from "@/src/theme/theme";

const logo = require("../../assets/images/eri-community.jpg");

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut, refreshUser } = useAuth();
  const [confirm, setConfirm] = useState(false);
  const [redeemCode, setRedeemCode] = useState("");
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState<string | null>(null);

  const shareCode = async () => {
    if (!user?.referral_code) return;
    try {
      await Share.share({
        message: `Join me on EriNomadsChat and get $2 free calling credit! Use my referral code ${user.referral_code} when you sign up. 🇪🇷`,
      });
    } catch {}
  };

  const redeem = async () => {
    if (!redeemCode.trim()) return;
    setRedeemBusy(true);
    setRedeemMsg(null);
    try {
      const res = await apiFetch<{ bonus: number }>("/referral/redeem", {
        method: "POST",
        body: { code: redeemCode.trim() },
      });
      await refreshUser();
      setRedeemMsg(`Success! $${res.bonus.toFixed(2)} added to your wallet.`);
      setRedeemCode("");
    } catch (e: any) {
      setRedeemMsg(e?.message || "Could not redeem code.");
    } finally {
      setRedeemBusy(false);
    }
  };

  const doLogout = async () => {
    setConfirm(false);
    await signOut();
    router.replace("/auth");
  };

  const rows = [
    { icon: "wallet-outline", label: "Wallet & credits", onPress: () => router.push("/(tabs)/wallet") },
    { icon: "earth-outline", label: "Calling rates", onPress: () => router.push("/(tabs)/wallet") },
    { icon: "time-outline", label: "Call history", onPress: () => router.push("/(tabs)/recents") },
    { icon: "people-outline", label: "Contacts", onPress: () => router.push("/(tabs)/contacts") },
  ] as const;

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm }]} testID="profile-screen">
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.headerTitle}>🇪🇷 Profile</Text>

        <View style={styles.card}>
          <View style={styles.logoWrap}>
            {user?.picture ? (
              <Image source={{ uri: user.picture }} style={styles.logo} contentFit="cover" />
            ) : (
              <Image source={logo} style={styles.logo} contentFit="cover" />
            )}
          </View>
          <Text testID="profile-name" style={styles.name}>
            {user?.name || "EriNomadsChat user"}
          </Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={styles.providerBadge}>
            <Ionicons
              name={user?.provider === "google" ? "logo-google" : "mail"}
              size={12}
              color={colors.brandPrimary}
            />
            <Text style={styles.providerText}>
              {user?.provider === "google" ? "Google account" : "Email account"}
            </Text>
          </View>
        </View>

        <View style={styles.balanceStrip}>
          <View>
            <Text style={styles.balanceLabel}>Balance</Text>
            <Text style={styles.balanceValue}>${(user?.wallet_balance ?? 0).toFixed(2)}</Text>
          </View>
          <Pressable
            testID="profile-add-credits"
            style={styles.addBtn}
            onPress={() => router.push("/(tabs)/wallet")}
          >
            <Ionicons name="add" size={18} color={colors.onBrandPrimary} />
            <Text style={styles.addBtnText}>Add credits</Text>
          </Pressable>
        </View>

        <View style={styles.referCard} testID="referral-card">
          <View style={styles.referHead}>
            <Ionicons name="gift" size={20} color={colors.brandPrimary} />
            <Text style={styles.referTitle}>Refer & earn</Text>
          </View>
          <Text style={styles.referSub}>
            Share your code — you both get $2 when a friend joins.
          </Text>

          <View style={styles.codeRow}>
            <View style={styles.codeBox}>
              <Text testID="referral-code" style={styles.codeText}>
                {user?.referral_code || "------"}
              </Text>
            </View>
            <Pressable testID="share-referral" style={styles.shareBtn} onPress={shareCode}>
              <Ionicons name="share-social" size={18} color={colors.onBrandPrimary} />
              <Text style={styles.shareText}>Share</Text>
            </Pressable>
          </View>

          <View style={styles.referStats}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{user?.referral_count ?? 0}</Text>
              <Text style={styles.statLabel}>Invited</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>${(user?.referral_earnings ?? 0).toFixed(2)}</Text>
              <Text style={styles.statLabel}>Earned</Text>
            </View>
          </View>

          {!user?.referred_by && (
            <View style={styles.redeemWrap}>
              <TextInput
                testID="redeem-code-input"
                value={redeemCode}
                onChangeText={(t) => setRedeemCode(t.toUpperCase())}
                placeholder="Got a code? Enter it"
                placeholderTextColor={colors.onSurfaceTertiary}
                autoCapitalize="characters"
                style={styles.redeemInput}
              />
              <Pressable
                testID="redeem-code-button"
                style={styles.redeemBtn}
                onPress={redeem}
                disabled={redeemBusy}
              >
                <Text style={styles.redeemBtnText}>{redeemBusy ? "…" : "Redeem"}</Text>
              </Pressable>
            </View>
          )}
          {redeemMsg && (
            <Text testID="redeem-msg" style={styles.redeemMsg}>
              {redeemMsg}
            </Text>
          )}
        </View>

        <View style={styles.menu}>
          {rows.map((r, i) => (
            <Pressable
              key={r.label}
              testID={`profile-menu-${i}`}
              style={[styles.menuRow, i < rows.length - 1 && styles.menuBorder]}
              onPress={r.onPress}
            >
              <Ionicons name={r.icon as any} size={22} color={colors.onSurfaceSecondary} />
              <Text style={styles.menuLabel}>{r.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceTertiary} />
            </Pressable>
          ))}
        </View>

        <Pressable testID="logout-button" style={styles.logoutBtn} onPress={() => setConfirm(true)}>
          <Ionicons name="log-out-outline" size={20} color={colors.error} />
          <Text style={styles.logoutText}>Log out</Text>
        </Pressable>
      </ScrollView>

      <Modal visible={confirm} transparent animationType="fade" onRequestClose={() => setConfirm(false)}>
        <View style={styles.backdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Log out?</Text>
            <Text style={styles.confirmSub}>You can sign back in anytime.</Text>
            <Pressable testID="confirm-logout" style={styles.confirmLogout} onPress={doLogout}>
              <Text style={styles.confirmLogoutText}>Log out</Text>
            </Pressable>
            <Pressable style={styles.cancelBtn} onPress={() => setConfirm(false)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface, paddingHorizontal: spacing.xl },
  headerTitle: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface, marginBottom: spacing.lg },
  card: { alignItems: "center", marginBottom: spacing.lg },
  logoWrap: {
    width: 96,
    height: 96,
    borderRadius: radius.lg,
    overflow: "hidden",
    ...shadow.card,
  },
  logo: { width: "100%", height: "100%" },
  name: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface, marginTop: spacing.md },
  email: { fontSize: font.base, color: colors.onSurfaceTertiary, marginTop: 2 },
  providerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.brandTertiary,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    marginTop: spacing.md,
  },
  providerText: { fontSize: font.sm, color: colors.brandPrimary, fontWeight: "700" },
  balanceStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  balanceLabel: { fontSize: font.base, color: colors.onSurfaceTertiary, fontWeight: "600" },
  balanceValue: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface, marginTop: 2 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.lg,
    height: 44,
    borderRadius: radius.pill,
  },
  addBtnText: { color: colors.onBrandPrimary, fontWeight: "700", fontSize: font.base },
  referCard: {
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  referHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  referTitle: { fontSize: font.lg, fontWeight: "800", color: colors.onSurface },
  referSub: { fontSize: font.base, color: colors.onSurfaceSecondary, marginTop: spacing.xs },
  codeRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  codeBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  codeText: { fontSize: font.xl, fontWeight: "800", letterSpacing: 3, color: colors.brand },
  shareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: spacing.lg,
    height: 48,
    borderRadius: radius.md,
  },
  shareText: { color: colors.onBrandPrimary, fontWeight: "700", fontSize: font.base },
  referStats: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    marginTop: spacing.md,
  },
  statItem: { flex: 1, alignItems: "center" },
  statDivider: { width: StyleSheet.hairlineWidth, height: 28, backgroundColor: colors.border },
  statValue: { fontSize: font.xl, fontWeight: "800", color: colors.onSurface },
  statLabel: { fontSize: font.sm, color: colors.onSurfaceTertiary, marginTop: 2 },
  redeemWrap: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  redeemInput: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    height: 48,
    paddingHorizontal: spacing.lg,
    fontSize: font.base,
    color: colors.onSurface,
  },
  redeemBtn: {
    backgroundColor: colors.onSurface,
    paddingHorizontal: spacing.lg,
    height: 48,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  redeemBtnText: { color: colors.onSurfaceInverse, fontWeight: "700", fontSize: font.base },
  redeemMsg: { marginTop: spacing.sm, color: colors.brandPrimary, fontWeight: "600", fontSize: font.base },
  menu: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  menuRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.lg },
  menuBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  menuLabel: { flex: 1, fontSize: font.lg, color: colors.onSurface, fontWeight: "500" },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    height: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.error,
  },
  logoutText: { color: colors.error, fontSize: font.lg, fontWeight: "700" },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  confirmCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, width: "100%", ...shadow.card },
  confirmTitle: { fontSize: font.xl, fontWeight: "700", color: colors.onSurface, textAlign: "center" },
  confirmSub: { fontSize: font.base, color: colors.onSurfaceTertiary, textAlign: "center", marginTop: spacing.xs, marginBottom: spacing.lg },
  confirmLogout: { backgroundColor: colors.error, height: 52, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  confirmLogoutText: { color: colors.onError, fontSize: font.lg, fontWeight: "700" },
  cancelBtn: { alignItems: "center", paddingVertical: spacing.md, marginTop: spacing.xs },
  cancelText: { color: colors.onSurfaceTertiary, fontSize: font.lg, fontWeight: "600" },
});
