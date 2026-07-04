import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { apiFetch } from "@/src/api/client";
import { colors, spacing, radius, font } from "@/src/theme/theme";

type Call = {
  id: string;
  number: string;
  name: string | null;
  country_code: string;
  country_name: string;
  flag: string;
  rate: number;
  status: string;
  duration_seconds: number;
  cost: number;
  created_at: string;
};

function fmtDuration(s: number) {
  if (!s) return "—";
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return m > 0 ? `${m}m ${sec}s` : `${sec}s`;
}

function fmtTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay)
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export default function RecentsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [calls, setCalls] = useState<Call[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ calls: Call[] }>("/calls");
      setCalls(data.calls);
    } catch {
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const redial = (c: Call) => {
    router.push({
      pathname: "/call",
      params: {
        number: c.number,
        country_code: c.country_code,
        flag: c.flag,
        country_name: c.country_name,
        rate: String(c.rate),
        name: c.name || "",
      },
    });
  };

  const renderItem = ({ item }: { item: Call }) => {
    const missed = item.status === "missed" || item.status === "failed";
    return (
      <Pressable testID={`recent-row-${item.id}`} style={styles.row} onPress={() => redial(item)}>
        <Text style={styles.flag}>{item.flag}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, missed && { color: colors.error }]} numberOfLines={1}>
            {item.name || item.number}
          </Text>
          <View style={styles.metaRow}>
            <Ionicons
              name={missed ? "close-circle" : "arrow-up-circle"}
              size={14}
              color={missed ? colors.error : colors.brandPrimary}
            />
            <Text style={styles.meta}>
              {item.country_name} · {fmtDuration(item.duration_seconds)}
            </Text>
          </View>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={styles.time}>{fmtTime(item.created_at)}</Text>
          {item.cost > 0 && <Text style={styles.cost}>-${item.cost.toFixed(2)}</Text>}
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm }]} testID="recents-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Recents</Text>
      </View>
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.brandPrimary} />
        </View>
      ) : calls.length === 0 ? (
        <View style={styles.center} testID="recents-empty">
          <View style={styles.emptyIcon}>
            <Ionicons name="time-outline" size={40} color={colors.onSurfaceTertiary} />
          </View>
          <Text style={styles.emptyTitle}>No recent calls</Text>
          <Text style={styles.emptySub}>Your call history will appear here.</Text>
        </View>
      ) : (
        <FlatList
          data={calls}
          keyExtractor={(c) => c.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.brandPrimary}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: { paddingHorizontal: spacing.xl, marginBottom: spacing.sm },
  headerTitle: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  emptyIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  emptyTitle: { fontSize: font.xl, fontWeight: "700", color: colors.onSurface },
  emptySub: { fontSize: font.base, color: colors.onSurfaceTertiary },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: spacing.xl + 34 },
  flag: { fontSize: 30 },
  name: { fontSize: font.lg, fontWeight: "600", color: colors.onSurface },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  meta: { fontSize: font.base, color: colors.onSurfaceTertiary },
  time: { fontSize: font.sm, color: colors.onSurfaceTertiary },
  cost: { fontSize: font.sm, color: colors.onSurfaceSecondary, fontWeight: "600", marginTop: 2 },
});
