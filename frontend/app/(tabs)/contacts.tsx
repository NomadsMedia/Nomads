import React, { useCallback, useState, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { apiFetch } from "@/src/api/client";
import CountryPicker, { Country } from "@/src/components/CountryPicker";
import { colors, spacing, radius, font, shadow } from "@/src/theme/theme";

type Contact = {
  id: string;
  name: string;
  number: string;
  country_code: string | null;
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

export default function ContactsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [countries, setCountries] = useState<Country[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [num, setNum] = useState("");
  const [country, setCountry] = useState<Country | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Contact | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, r] = await Promise.all([
        apiFetch<{ contacts: Contact[] }>("/contacts"),
        apiFetch<{ countries: Country[] }>("/rates"),
      ]);
      setContacts(c.contacts);
      setCountries(r.countries);
      if (!country) setCountry(r.countries.find((x) => x.code === "ER") || r.countries[0]);
    } catch {
    } finally {
      setLoading(false);
    }
  }, [country]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) => c.name.toLowerCase().includes(q) || c.number.includes(q)
    );
  }, [query, contacts]);

  const save = async () => {
    if (!name.trim() || !num.trim() || !country) return;
    setSaving(true);
    try {
      const full = `${country.dial_code}${num.replace(/^0+/, "")}`;
      await apiFetch("/contacts", {
        method: "POST",
        body: { name: name.trim(), number: full, country_code: country.code },
      });
      setName("");
      setNum("");
      setAddOpen(false);
      load();
    } catch {
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await apiFetch(`/contacts/${deleteTarget.id}`, { method: "DELETE" });
    setDeleteTarget(null);
    load();
  };

  const callContact = (c: Contact) => {
    const cc = countries.find((x) => x.code === c.country_code);
    router.push({
      pathname: "/call",
      params: {
        number: c.number,
        country_code: c.country_code || "US",
        flag: cc?.flag || "🌐",
        country_name: cc?.name || "International",
        rate: String(cc?.rate ?? 0.05),
        name: c.name,
      },
    });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + spacing.sm }]} testID="contacts-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Contacts</Text>
        <Pressable testID="add-contact-button" style={styles.addBtn} onPress={() => setAddOpen(true)}>
          <Ionicons name="add" size={24} color={colors.onBrandPrimary} />
        </Pressable>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search" size={18} color={colors.onSurfaceTertiary} />
        <TextInput
          testID="contacts-search-input"
          value={query}
          onChangeText={setQuery}
          placeholder="Search contacts"
          placeholderTextColor={colors.onSurfaceTertiary}
          style={styles.searchInput}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.brandPrimary} />
        </View>
      ) : filtered.length === 0 ? (
        <View style={styles.center} testID="contacts-empty">
          <View style={styles.emptyIcon}>
            <Ionicons name="people-outline" size={40} color={colors.onSurfaceTertiary} />
          </View>
          <Text style={styles.emptyTitle}>No contacts yet</Text>
          <Text style={styles.emptySub}>Tap + to add someone to call.</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          renderItem={({ item }) => (
            <Pressable
              testID={`contact-row-${item.id}`}
              style={styles.row}
              onPress={() => callContact(item)}
              onLongPress={() => setDeleteTarget(item)}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials(item.name)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.name}</Text>
                <Text style={styles.num}>{item.number}</Text>
              </View>
              <Pressable
                testID={`contact-call-${item.id}`}
                style={styles.callIcon}
                onPress={() => callContact(item)}
                hitSlop={10}
              >
                <Ionicons name="call" size={20} color={colors.brandPrimary} />
              </Pressable>
            </Pressable>
          )}
        />
      )}

      {/* Add contact modal */}
      <Modal visible={addOpen} animationType="slide" transparent onRequestClose={() => setAddOpen(false)}>
        <View style={styles.backdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
            <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
              <View style={styles.handle} />
              <Text style={styles.sheetTitle}>New contact</Text>
              <TextInput
                testID="new-contact-name"
                value={name}
                onChangeText={setName}
                placeholder="Name"
                placeholderTextColor={colors.onSurfaceTertiary}
                style={styles.input}
              />
              <View style={styles.numberRow}>
                <Pressable
                  testID="new-contact-country"
                  style={styles.dialChip}
                  onPress={() => setPickerOpen(true)}
                >
                  <Text style={{ fontSize: 18 }}>{country?.flag ?? "🌐"}</Text>
                  <Text style={styles.dialText}>{country?.dial_code ?? "+"}</Text>
                </Pressable>
                <TextInput
                  testID="new-contact-number"
                  value={num}
                  onChangeText={setNum}
                  placeholder="Phone number"
                  placeholderTextColor={colors.onSurfaceTertiary}
                  keyboardType="phone-pad"
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                />
              </View>
              <Pressable
                testID="save-contact-button"
                style={({ pressed }) => [styles.saveBtn, pressed && { opacity: 0.85 }]}
                onPress={save}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={colors.onBrandPrimary} />
                ) : (
                  <Text style={styles.saveBtnText}>Save contact</Text>
                )}
              </Pressable>
              <Pressable style={styles.cancelBtn} onPress={() => setAddOpen(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Delete confirm */}
      <Modal visible={!!deleteTarget} transparent animationType="fade" onRequestClose={() => setDeleteTarget(null)}>
        <View style={styles.centerBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Delete contact?</Text>
            <Text style={styles.confirmSub}>{deleteTarget?.name} will be removed.</Text>
            <Pressable testID="confirm-delete-contact" style={styles.deleteBtn} onPress={confirmDelete}>
              <Text style={styles.deleteBtnText}>Delete</Text>
            </Pressable>
            <Pressable style={styles.cancelBtn} onPress={() => setDeleteTarget(null)}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <CountryPicker
        visible={pickerOpen}
        countries={countries}
        onSelect={(c) => {
          setCountry(c);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.sm,
  },
  headerTitle: { fontSize: font.xxl, fontWeight: "800", color: colors.onSurface },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
    marginHorizontal: spacing.xl,
    marginBottom: spacing.md,
  },
  searchInput: { flex: 1, fontSize: font.lg, color: colors.onSurface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyIcon: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  emptyTitle: { fontSize: font.xl, fontWeight: "700", color: colors.onSurface },
  emptySub: { fontSize: font.base, color: colors.onSurfaceTertiary, marginTop: spacing.xs },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.divider, marginLeft: spacing.xl + 52 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brandSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: font.lg, fontWeight: "700", color: colors.onBrandSecondary },
  name: { fontSize: font.lg, fontWeight: "600", color: colors.onSurface },
  num: { fontSize: font.base, color: colors.onSurfaceTertiary, marginTop: 2 },
  callIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.xl,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceTertiary,
    marginBottom: spacing.md,
  },
  sheetTitle: { fontSize: font.xl, fontWeight: "700", color: colors.onSurface, marginBottom: spacing.lg },
  input: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    height: 52,
    fontSize: font.lg,
    color: colors.onSurface,
    marginBottom: spacing.md,
  },
  numberRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.md },
  dialChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 52,
  },
  dialText: { fontSize: font.lg, fontWeight: "700", color: colors.onSurface },
  saveBtn: {
    backgroundColor: colors.brandPrimary,
    height: 54,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.sm,
  },
  saveBtnText: { color: colors.onBrandPrimary, fontSize: font.lg, fontWeight: "700" },
  cancelBtn: { alignItems: "center", paddingVertical: spacing.md, marginTop: spacing.xs },
  cancelText: { color: colors.onSurfaceTertiary, fontSize: font.lg, fontWeight: "600" },
  centerBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  confirmCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    width: "100%",
    ...shadow.card,
  },
  confirmTitle: { fontSize: font.xl, fontWeight: "700", color: colors.onSurface, textAlign: "center" },
  confirmSub: {
    fontSize: font.base,
    color: colors.onSurfaceTertiary,
    textAlign: "center",
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
  },
  deleteBtn: {
    backgroundColor: colors.error,
    height: 52,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteBtnText: { color: colors.onError, fontSize: font.lg, fontWeight: "700" },
});
