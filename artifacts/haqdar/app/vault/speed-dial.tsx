import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
  Platform,
  Linking,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";
import { useHotkeys } from "@/context/HotkeyContext";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

export default function SpeedDialScreen() {
  const colors = useColors();
  const { hotkeys, setHotkey, removeHotkey } = useHotkeys();
  const [editing, setEditing] = useState<string | null>(null);
  const [draftNumber, setDraftNumber] = useState("");
  const [draftLabel, setDraftLabel] = useState("");
  const [saving, setSaving] = useState(false);

  const getMapping = (key: string) => hotkeys.find((h) => h.key === key);

  const openEdit = (key: string) => {
    const existing = getMapping(key);
    setDraftNumber(existing?.phoneNumber ?? "");
    setDraftLabel(existing?.label ?? "");
    setEditing(key);
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const cancelEdit = () => {
    setEditing(null);
    setDraftNumber("");
    setDraftLabel("");
  };

  const saveMapping = async () => {
    if (!editing) return;
    const cleaned = draftNumber.replace(/\s/g, "");
    if (!cleaned) {
      Alert.alert("Number required", "Enter a phone number to assign to this key.");
      return;
    }
    setSaving(true);
    try {
      await setHotkey({ key: editing, phoneNumber: cleaned, label: draftLabel.trim() });
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      cancelEdit();
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = (key: string) => {
    Alert.alert(
      `Remove hotkey ${key}`,
      "This will unassign the speed dial for this key.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            await removeHotkey(key);
            if (Platform.OS !== "web") {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
            }
          },
        },
      ]
    );
  };

  const testCall = (phoneNumber: string) => {
    Linking.openURL(`tel:${phoneNumber}`).catch(() => {});
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.infoBox}>
        <Feather name="info" size={14} color={colors.mutedForeground} />
        <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
          On the calculator, type a digit (1–9, 0) then press{" "}
          <Text style={{ fontWeight: "700" as const }}>+/−</Text> to instantly
          call the number assigned to that key. Nobody can tell it's a dialer.
        </Text>
      </View>

      {DIGITS.map((key) => {
        const mapping = getMapping(key);
        const isEditing = editing === key;

        return (
          <View
            key={key}
            style={[
              styles.card,
              { backgroundColor: colors.card, borderColor: colors.border },
              isEditing && { borderColor: colors.primary },
            ]}
          >
            {/* Row header */}
            <View style={styles.cardHeader}>
              <View style={[styles.keyBadge, { backgroundColor: colors.muted }]}>
                <Text style={[styles.keyLabel, { color: colors.foreground }]}>{key}</Text>
              </View>

              {mapping && !isEditing ? (
                <View style={styles.mappingInfo}>
                  <View style={styles.mappingText}>
                    {mapping.label ? (
                      <Text style={[styles.label, { color: colors.foreground }]} numberOfLines={1}>
                        {mapping.label}
                      </Text>
                    ) : null}
                    <Text style={[styles.phone, { color: colors.mutedForeground }]} numberOfLines={1}>
                      {mapping.phoneNumber}
                    </Text>
                  </View>
                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.primary + "20" }]}
                      onPress={() => testCall(mapping.phoneNumber)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Feather name="phone" size={14} color={colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.muted }]}
                      onPress={() => openEdit(key)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Feather name="edit-2" size={14} color={colors.foreground} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.destructive + "20" }]}
                      onPress={() => handleRemove(key)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Feather name="trash-2" size={14} color={colors.destructive} />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : !isEditing ? (
                <TouchableOpacity
                  style={[styles.assignBtn, { borderColor: colors.border }]}
                  onPress={() => openEdit(key)}
                  activeOpacity={0.7}
                >
                  <Feather name="plus" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.assignText, { color: colors.mutedForeground }]}>
                    Assign number
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Inline edit form */}
            {isEditing && (
              <View style={styles.editForm}>
                <View style={[styles.inputWrap, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Feather name="phone" size={14} color={colors.mutedForeground} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: colors.foreground }]}
                    placeholder="Phone number (e.g. 03001234567)"
                    placeholderTextColor={colors.mutedForeground}
                    value={draftNumber}
                    onChangeText={setDraftNumber}
                    keyboardType="phone-pad"
                    autoFocus
                    returnKeyType="next"
                  />
                </View>
                <View style={[styles.inputWrap, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <Feather name="tag" size={14} color={colors.mutedForeground} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: colors.foreground }]}
                    placeholder="Label (e.g. Mama, Lawyer) — optional"
                    placeholderTextColor={colors.mutedForeground}
                    value={draftLabel}
                    onChangeText={setDraftLabel}
                    returnKeyType="done"
                    onSubmitEditing={saveMapping}
                  />
                </View>
                <View style={styles.editActions}>
                  <TouchableOpacity
                    style={[styles.editBtn, { backgroundColor: colors.muted }]}
                    onPress={cancelEdit}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.editBtnText, { color: colors.foreground }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.editBtn,
                      styles.editBtnPrimary,
                      { backgroundColor: colors.primary, opacity: saving ? 0.6 : 1 },
                    ]}
                    onPress={saveMapping}
                    disabled={saving}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.editBtnText, { color: "#fff" }]}>
                      {saving ? "Saving…" : "Save"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        );
      })}

      <Text style={[styles.footer, { color: colors.mutedForeground }]}>
        Hotkeys are stored securely on this device and backed up to your cloud vault.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  infoBox: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "rgba(120,120,128,0.12)",
    marginBottom: 4,
    alignItems: "flex-start",
  },
  infoText: { flex: 1, fontSize: 13, lineHeight: 19 },
  card: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: "hidden",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
  },
  keyBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  keyLabel: {
    fontSize: 18,
    fontWeight: "600" as const,
  },
  mappingInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  mappingText: { flex: 1 },
  label: { fontSize: 14, fontWeight: "600" as const, marginBottom: 1 },
  phone: { fontSize: 13 },
  actions: { flexDirection: "row", gap: 6 },
  actionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  assignBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderStyle: "dashed" as const,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  assignText: { fontSize: 13 },
  editForm: {
    padding: 12,
    paddingTop: 0,
    gap: 8,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 42,
  },
  inputIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 14 },
  editActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  editBtn: {
    flex: 1,
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  editBtnPrimary: {},
  editBtnText: { fontSize: 14, fontWeight: "600" as const },
  footer: {
    fontSize: 12,
    textAlign: "center",
    marginTop: 8,
    lineHeight: 18,
  },
});
