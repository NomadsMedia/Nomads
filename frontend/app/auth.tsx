import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@/src/context/AuthContext";
import { colors, spacing, radius, font, shadow } from "@/src/theme/theme";

const logo = require("../assets/images/eri-community.jpg");

function extractSessionId(url: string): string | null {
  const patterns = [/session_id=([^&#]+)/, /session-id=([^&#]+)/];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return decodeURIComponent(m[1]);
  }
  return null;
}

export default function AuthScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signIn, signUp, googleSignIn } = useAuth();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [referral, setReferral] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const submit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    if (mode === "register" && !name.trim()) {
      setError("Please enter your name.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") await signIn(email.trim(), password);
      else await signUp(name.trim(), email.trim(), password, referral.trim() || undefined);
      router.replace("/(tabs)");
    } catch (e: any) {
      setError(e?.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      const redirectUrl =
        Platform.OS === "web"
          ? window.location.origin + "/"
          : Linking.createURL("auth");
      const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;

      if (Platform.OS === "web") {
        window.location.href = authUrl;
        return;
      }
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
      if (result.type === "success" && result.url) {
        const sessionId = extractSessionId(result.url);
        if (sessionId) {
          await googleSignIn(sessionId);
          router.replace("/(tabs)");
          return;
        }
      }
      if (result.type !== "cancel" && result.type !== "dismiss") {
        setError("Google sign-in could not be completed.");
      }
    } catch (e: any) {
      setError(e?.message || "Google sign-in failed.");
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]} testID="auth-screen">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.xl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logoWrap}>
            <Image source={logo} style={styles.logo} contentFit="cover" />
          </View>
          <Text style={styles.brand} numberOfLines={1} adjustsFontSizeToFit>
            <Text style={styles.brandFlag}>🇪🇷 </Text>EriNomadsChat
          </Text>
          <Text style={styles.subtitle}>
            {mode === "login" ? "Welcome back — call the world." : "Create your account to start calling."}
          </Text>

          <View style={styles.form}>
            {mode === "register" && (
              <View style={styles.field}>
                <Text style={styles.label}>Name</Text>
                <TextInput
                  testID="auth-name-input"
                  value={name}
                  onChangeText={setName}
                  placeholder="Your name"
                  placeholderTextColor={colors.onSurfaceTertiary}
                  style={styles.input}
                />
              </View>
            )}
            <View style={styles.field}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                testID="auth-email-input"
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={colors.onSurfaceTertiary}
                autoCapitalize="none"
                keyboardType="email-address"
                style={styles.input}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <TextInput
                testID="auth-password-input"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.onSurfaceTertiary}
                secureTextEntry
                style={styles.input}
              />
            </View>

            {mode === "register" && (
              <View style={styles.field}>
                <Text style={styles.label}>Referral code (optional)</Text>
                <TextInput
                  testID="auth-referral-input"
                  value={referral}
                  onChangeText={(t) => setReferral(t.toUpperCase())}
                  placeholder="Enter code for $2 bonus"
                  placeholderTextColor={colors.onSurfaceTertiary}
                  autoCapitalize="characters"
                  style={styles.input}
                />
              </View>
            )}

            {mode === "register" && (
              <View style={styles.promo} testID="auth-promo">
                <Ionicons name="gift" size={16} color={colors.brandPrimary} />
                <Text style={styles.promoText}>
                  Your first call is free — plus $5 in welcome credit.
                </Text>
              </View>
            )}

            {error && (
              <Text testID="auth-error" style={styles.error}>
                {error}
              </Text>
            )}

            <Pressable
              testID="auth-submit-button"
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              onPress={submit}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color={colors.onBrandPrimary} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === "login" ? "Log in" : "Create account"}
                </Text>
              )}
            </Pressable>

            <View style={styles.dividerRow}>
              <View style={styles.line} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.line} />
            </View>

            <Pressable
              testID="google-signin-button"
              style={({ pressed }) => [styles.googleBtn, pressed && styles.pressed]}
              onPress={handleGoogle}
              disabled={googleBusy}
            >
              {googleBusy ? (
                <ActivityIndicator color={colors.onSurface} />
              ) : (
                <>
                  <Ionicons name="logo-google" size={20} color="#EA4335" />
                  <Text style={styles.googleBtnText}>Continue with Google</Text>
                </>
              )}
            </Pressable>

            <Pressable
              testID="auth-toggle-mode"
              style={styles.toggle}
              onPress={() => {
                setMode(mode === "login" ? "register" : "login");
                setError(null);
              }}
            >
              <Text style={styles.toggleText}>
                {mode === "login" ? "New here? " : "Already have an account? "}
                <Text style={styles.toggleLink}>
                  {mode === "login" ? "Create an account" : "Log in"}
                </Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  scroll: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl },
  logoWrap: {
    alignSelf: "center",
    width: 96,
    height: 96,
    borderRadius: radius.lg,
    overflow: "hidden",
    ...shadow.card,
  },
  logo: { width: "100%", height: "100%" },
  brand: {
    textAlign: "center",
    fontSize: 30,
    fontWeight: "800",
    color: colors.onSurface,
    marginTop: spacing.lg,
    letterSpacing: 0.5,
    paddingHorizontal: spacing.lg,
  },
  brandFlag: { fontSize: 26 },
  subtitle: {
    textAlign: "center",
    fontSize: font.lg,
    color: colors.onSurfaceTertiary,
    marginTop: spacing.xs,
    marginBottom: spacing.xl,
  },
  form: { gap: spacing.md },
  field: { gap: spacing.xs },
  label: { fontSize: font.base, color: colors.onSurfaceSecondary, fontWeight: "600" },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    height: 52,
    fontSize: font.lg,
    color: colors.onSurface,
  },
  error: { color: colors.error, fontSize: font.base, fontWeight: "500" },
  promo: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.brandTertiary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  promoText: { flex: 1, color: colors.brandPrimary, fontSize: font.base, fontWeight: "600" },
  primaryBtn: {
    backgroundColor: colors.brandPrimary,
    height: 54,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.sm,
    ...shadow.soft,
  },
  primaryBtnText: { color: colors.onBrandPrimary, fontSize: font.lg, fontWeight: "700" },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  dividerRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginVertical: spacing.sm },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
  dividerText: { color: colors.onSurfaceTertiary, fontSize: font.base },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    height: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  googleBtnText: { fontSize: font.lg, fontWeight: "600", color: colors.onSurface },
  toggle: { alignItems: "center", marginTop: spacing.lg },
  toggleText: { fontSize: font.base, color: colors.onSurfaceTertiary },
  toggleLink: { color: colors.brandPrimary, fontWeight: "700" },
});
