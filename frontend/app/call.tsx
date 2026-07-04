import React, { useEffect, useRef, useState, useCallback } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, cancelAnimation } from "react-native-reanimated";
import { apiFetch } from "@/src/api/client";
import { useAuth } from "@/src/context/AuthContext";
import { colors, spacing, radius, font, IN_CALL_BG } from "@/src/theme/theme";

type Status = "connecting" | "active" | "error";

function fmt(s: number) {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = (s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}

export default function CallScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { refreshUser } = useAuth();
  const params = useLocalSearchParams<{
    number: string;
    country_code: string;
    flag: string;
    country_name: string;
    rate: string;
    name?: string;
  }>();

  const [status, setStatus] = useState<Status>("connecting");
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const callIdRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const endedRef = useRef(false);
  const pulse = useSharedValue(1);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const displayName = params.name || params.number;

  const finish = useCallback(
    async (statusToSave: "completed" | "missed") => {
      if (endedRef.current) return;
      endedRef.current = true;
      if (timerRef.current) clearInterval(timerRef.current);
      cancelAnimation(pulse);
      const cid = callIdRef.current;
      if (cid) {
        try {
          await apiFetch("/calls/end", {
            method: "POST",
            body: { call_id: cid, duration_seconds: seconds, status: statusToSave },
          });
          await refreshUser();
        } catch {}
      }
      router.back();
    },
    [seconds, refreshUser, router, pulse]
  );

  useEffect(() => {
    let connectTimeout: ReturnType<typeof setTimeout>;
    (async () => {
      try {
        const data = await apiFetch<{ call: { id: string } }>("/calls/start", {
          method: "POST",
          body: {
            number: params.number,
            country_code: params.country_code,
            name: params.name || null,
          },
        });
        callIdRef.current = data.call.id;
        pulse.value = withRepeat(withTiming(1.12, { duration: 900 }), -1, true);
        connectTimeout = setTimeout(() => {
          setStatus("active");
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          pulse.value = 1;
          timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
        }, 2500);
      } catch (e: any) {
        setStatus("error");
        setErrorMsg(e?.status === 402 ? "Not enough credits. Add funds to call." : e?.message || "Call failed.");
      }
    })();
    return () => {
      if (connectTimeout) clearTimeout(connectTimeout);
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.container} testID="call-screen">
      <Image source={{ uri: IN_CALL_BG }} style={StyleSheet.absoluteFill} contentFit="cover" />
      <LinearGradient
        colors={["rgba(10,40,30,0.55)", "rgba(10,25,20,0.85)", "rgba(5,15,12,0.96)"]}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.top, { paddingTop: insets.top + spacing.xxl }]}>
        <Text style={styles.flag}>{params.flag}</Text>
        <Text testID="call-name" style={styles.name} numberOfLines={1}>
          {displayName}
        </Text>
        <Text style={styles.country}>{params.country_name}</Text>

        {status === "connecting" && <Text testID="call-status" style={styles.status}>Connecting…</Text>}
        {status === "active" && (
          <Text testID="call-timer" style={styles.timer}>
            {fmt(seconds)}
          </Text>
        )}
        {status === "error" && (
          <Text testID="call-error" style={styles.errorText}>
            {errorMsg}
          </Text>
        )}

        <Animated.View style={[styles.avatarRing, pulseStyle]}>
          <View style={styles.avatarInner}>
            <Ionicons name="person" size={54} color="rgba(255,255,255,0.9)" />
          </View>
        </Animated.View>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.xxl }]}>
        {status === "error" ? (
          <Pressable testID="call-close-button" style={styles.endBtn} onPress={() => router.back()}>
            <Ionicons name="close" size={34} color="#fff" />
          </Pressable>
        ) : (
          <>
            <View style={styles.controlsGrid}>
              <ControlButton
                testID="call-mute"
                icon={muted ? "mic-off" : "mic"}
                label="mute"
                active={muted}
                onPress={() => {
                  Haptics.selectionAsync();
                  setMuted((m) => !m);
                }}
              />
              <ControlButton testID="call-keypad" icon="keypad" label="keypad" onPress={() => Haptics.selectionAsync()} />
              <ControlButton
                testID="call-speaker"
                icon="volume-high"
                label="speaker"
                active={speaker}
                onPress={() => {
                  Haptics.selectionAsync();
                  setSpeaker((s) => !s);
                }}
              />
            </View>
            <Pressable
              testID="call-end-button"
              style={({ pressed }) => [styles.endBtn, pressed && { opacity: 0.85 }]}
              onPress={() => finish(status === "active" ? "completed" : "missed")}
            >
              <Ionicons name="call" size={34} color="#fff" style={{ transform: [{ rotate: "135deg" }] }} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

function ControlButton({
  icon,
  label,
  active,
  onPress,
  testID,
}: {
  icon: any;
  label: string;
  active?: boolean;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable testID={testID} style={styles.controlWrap} onPress={onPress}>
      <BlurView intensity={30} tint="light" style={[styles.control, active && styles.controlActive]}>
        <Ionicons name={icon} size={26} color={active ? colors.brand : "#fff"} />
      </BlurView>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.brand },
  top: { alignItems: "center", paddingHorizontal: spacing.xl },
  flag: { fontSize: 40, marginBottom: spacing.sm },
  name: { fontSize: 30, fontWeight: "800", color: "#fff", textAlign: "center" },
  country: { fontSize: font.lg, color: "rgba(255,255,255,0.7)", marginTop: 4 },
  status: { fontSize: font.lg, color: "rgba(255,255,255,0.85)", marginTop: spacing.md, letterSpacing: 1 },
  timer: { fontSize: font.xl, color: "#fff", fontWeight: "600", marginTop: spacing.md },
  errorText: { fontSize: font.lg, color: "#FFD9D9", marginTop: spacing.md, textAlign: "center" },
  avatarRing: {
    marginTop: spacing.xxxl,
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  avatarInner: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", gap: spacing.xl },
  controlsGrid: { flexDirection: "row", justifyContent: "center", gap: spacing.xxl },
  controlWrap: { alignItems: "center", gap: spacing.sm },
  control: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  controlActive: { backgroundColor: "#fff" },
  controlLabel: { color: "rgba(255,255,255,0.8)", fontSize: font.sm, textTransform: "capitalize" },
  endBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
});
