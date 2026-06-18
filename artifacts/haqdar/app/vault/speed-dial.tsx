import React, { useState, useCallback } from "react";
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
  ActivityIndicator,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  useAudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setIsAudioActiveAsync,
} from "expo-audio";
import { useColors } from "@/hooks/useColors";
import { useHotkeys } from "@/context/HotkeyContext";
import { transcribeAudio } from "@/utils/stt";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

export default function SpeedDialScreen() {
  const colors = useColors();
  const {
    hotkeys, setHotkey, removeHotkey,
    sosNumber, setSosContact, removeSosContact,
    sosKeyword, setSosKeyword, removeSosKeyword,
  } = useHotkeys();

  const [editing, setEditing] = useState<string | null>(null);
  const [draftNumber, setDraftNumber] = useState("");
  const [draftLabel, setDraftLabel] = useState("");
  const [saving, setSaving] = useState(false);

  // SOS number edit state
  const [editingSos, setEditingSos] = useState(false);
  const [sosDraft, setSosDraft] = useState("");
  const [savingSos, setSavingSos] = useState(false);

  // Voice keyword edit state
  const [editingKw, setEditingKw] = useState(false);
  const [kwDraft, setKwDraft] = useState("");
  const [savingKw, setSavingKw] = useState(false);

  // Voice recording for keyword capture
  const kwRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [kwRecording, setKwRecording] = useState(false);
  const [kwTranscribing, setKwTranscribing] = useState(false);

  const getMapping = (key: string) => hotkeys.find((h) => h.key === key);

  const openEdit = (key: string) => {
    const existing = getMapping(key);
    setDraftNumber(existing?.phoneNumber ?? "");
    setDraftLabel(existing?.label ?? "");
    setEditing(key);
    setEditingSos(false);
    setEditingKw(false);
    if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const cancelEdit = () => { setEditing(null); setDraftNumber(""); setDraftLabel(""); };

  const saveMapping = async () => {
    if (!editing) return;
    const cleaned = draftNumber.replace(/\s/g, "");
    if (!cleaned) { Alert.alert("Number required", "Enter a phone number."); return; }
    setSaving(true);
    try {
      await setHotkey({ key: editing, phoneNumber: cleaned, label: draftLabel.trim() });
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      cancelEdit();
    } finally { setSaving(false); }
  };

  const handleRemove = (key: string) => {
    Alert.alert(`Remove hotkey ${key}`, "This will unassign the speed dial for this key.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => {
        await removeHotkey(key);
        if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }},
    ]);
  };

  const openSosEdit = () => { setSosDraft(sosNumber ?? ""); setEditingSos(true); setEditing(null); setEditingKw(false); };
  const cancelSosEdit = () => { setEditingSos(false); setSosDraft(""); };
  const saveSos = async () => {
    const cleaned = sosDraft.replace(/\s/g, "");
    if (!cleaned) { Alert.alert("Number required", "Enter a phone number for your SOS contact."); return; }
    setSavingSos(true);
    try {
      await setSosContact(cleaned);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      cancelSosEdit();
    } finally { setSavingSos(false); }
  };
  const handleRemoveSos = () => {
    Alert.alert("Remove SOS contact", "The emergency message feature will be disabled.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => {
        await removeSosContact();
        await removeSosKeyword();
        if ((Platform.OS as string) !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }},
    ]);
  };

  const openKwEdit = () => { setKwDraft(sosKeyword ?? ""); setEditingKw(true); setEditingSos(false); setEditing(null); };
  const cancelKwEdit = useCallback(async () => {
    if (kwRecording) {
      try { await kwRecorder.stop(); } catch {}
      setKwRecording(false);
    }
    setEditingKw(false);
    setKwDraft("");
  }, [kwRecording, kwRecorder]);

  const saveKw = async () => {
    const cleaned = kwDraft.trim();
    if (!cleaned) { Alert.alert("Word required", "Enter or record a trigger word or phrase."); return; }
    setSavingKw(true);
    try {
      await setSosKeyword(cleaned);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setEditingKw(false);
      setKwDraft("");
    } finally { setSavingKw(false); }
  };
  const handleRemoveKw = () => {
    Alert.alert("Remove voice trigger", "Voice detection will be turned off.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => {
        await removeSosKeyword();
        if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }},
    ]);
  };

  // ── Keyword voice recording ────────────────────────────────────────────────
  const startKwRecording = useCallback(async () => {
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) { Alert.alert("Permission needed", "Allow microphone access to record your trigger word."); return; }
      if (Platform.OS !== "web") await setIsAudioActiveAsync(true);
      await kwRecorder.prepareToRecordAsync();
      kwRecorder.record();
      setKwRecording(true);
      if ((Platform.OS as string) !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch {
      Alert.alert("Recording failed", "Could not start recording.");
    }
  }, [kwRecorder]);

  const stopKwRecording = useCallback(async () => {
    if (!kwRecording) return;
    setKwRecording(false);
    setKwTranscribing(true);
    try {
      await kwRecorder.stop();
      const uri = kwRecorder.uri;
      if (uri) {
        const transcript = await transcribeAudio(uri);
        // Use full transcript as the keyword (user can trim)
        setKwDraft(transcript.trim());
        if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    } catch {
      Alert.alert("Could not transcribe", "Try speaking clearly and try again, or type the word manually.");
    } finally {
      setKwTranscribing(false);
    }
  }, [kwRecording, kwRecorder]);

  const testCall = (phoneNumber: string) => Linking.openURL(`tel:${phoneNumber}`).catch(() => {});

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* ── SOS Contact card ─────────────────────────────────────────── */}
      <View style={[styles.sosCard, { backgroundColor: "#FFF0F0", borderColor: "#FF3B30" }]}>
        {/* Header */}
        <View style={styles.sosHeader}>
          <View style={[styles.sosBadge, { backgroundColor: "#FF3B30" }]}>
            <Feather name="alert-triangle" size={16} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.sosTitle, { color: "#FF3B30" }]}>SOS Contact</Text>
            <Text style={[styles.sosSub, { color: colors.mutedForeground }]}>
              Double-press{" "}<Text style={{ fontWeight: "700" as const }}>%</Text>{" "}on the calculator, or say your trigger word, to send an emergency message with your location.
            </Text>
          </View>
        </View>

        {/* Phone number row */}
        {!editingSos ? (
          sosNumber ? (
            <View style={styles.sosRow}>
              <Feather name="phone" size={14} color="#FF3B30" />
              <Text style={[styles.sosPhone, { color: colors.foreground }]} numberOfLines={1}>{sosNumber}</Text>
              <View style={styles.sosActions}>
                <TouchableOpacity style={[styles.actionBtn, { backgroundColor: "#FF3B3020" }]} onPress={() => testCall(sosNumber)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Feather name="phone" size={14} color="#FF3B30" />
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.muted }]} onPress={openSosEdit} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Feather name="edit-2" size={14} color={colors.foreground} />
                </TouchableOpacity>
                <TouchableOpacity style={[styles.actionBtn, { backgroundColor: "#FF3B3020" }]} onPress={handleRemoveSos} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Feather name="trash-2" size={14} color="#FF3B30" />
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <TouchableOpacity style={[styles.assignBtn, { borderColor: "#FF3B3060" }]} onPress={openSosEdit} activeOpacity={0.7}>
              <Feather name="plus" size={14} color="#FF3B30" />
              <Text style={[styles.assignText, { color: "#FF3B30" }]}>Add SOS number</Text>
            </TouchableOpacity>
          )
        ) : (
          <View style={styles.editForm}>
            <View style={[styles.inputWrap, { backgroundColor: colors.background, borderColor: "#FF3B30" }]}>
              <Feather name="phone" size={14} color="#FF3B30" style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: colors.foreground }]}
                placeholder="Phone number (e.g. 03001234567)"
                placeholderTextColor={colors.mutedForeground}
                value={sosDraft}
                onChangeText={setSosDraft}
                keyboardType="phone-pad"
                autoFocus
                returnKeyType="done"
                onSubmitEditing={saveSos}
              />
            </View>
            <View style={styles.editActions}>
              <TouchableOpacity style={[styles.editBtn, { backgroundColor: colors.muted }]} onPress={cancelSosEdit} activeOpacity={0.7}>
                <Text style={[styles.editBtnText, { color: colors.foreground }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.editBtn, { backgroundColor: "#FF3B30", opacity: savingSos ? 0.6 : 1 }]} onPress={saveSos} disabled={savingSos} activeOpacity={0.7}>
                <Text style={[styles.editBtnText, { color: "#fff" }]}>{savingSos ? "Saving…" : "Save"}</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Voice trigger row — only shown when a phone number is configured */}
        {sosNumber && (
          <>
            <View style={[styles.divider, { backgroundColor: "#FF3B3030" }]} />

            {!editingKw ? (
              sosKeyword ? (
                <View style={styles.sosRow}>
                  <Feather name="mic" size={14} color="#FF3B30" />
                  <Text style={[styles.sosPhone, { color: colors.foreground }]} numberOfLines={1}>
                    "{sosKeyword}"
                  </Text>
                  <View style={styles.sosActions}>
                    <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.muted }]} onPress={openKwEdit} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Feather name="edit-2" size={14} color={colors.foreground} />
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.actionBtn, { backgroundColor: "#FF3B3020" }]} onPress={handleRemoveKw} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Feather name="trash-2" size={14} color="#FF3B30" />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity style={[styles.assignBtn, { borderColor: "#FF3B3060" }]} onPress={openKwEdit} activeOpacity={0.7}>
                  <Feather name="mic" size={14} color="#FF3B30" />
                  <Text style={[styles.assignText, { color: "#FF3B30" }]}>Add voice trigger word</Text>
                </TouchableOpacity>
              )
            ) : (
              <View style={[styles.editForm, { paddingTop: 8 }]}>
                <Text style={[styles.kwHint, { color: colors.mutedForeground }]}>
                  Type a word, or tap the mic to record it — the calculator will listen for it and send your SOS automatically.
                </Text>

                {/* While recording: full-width stop button */}
                {kwRecording ? (
                  <TouchableOpacity
                    style={styles.stopRecordBtn}
                    onPress={stopKwRecording}
                    activeOpacity={0.8}
                  >
                    <Feather name="square" size={20} color="#fff" />
                    <Text style={styles.stopRecordText}>Tap to stop recording</Text>
                  </TouchableOpacity>
                ) : kwTranscribing ? (
                  <View style={styles.transcribingRow}>
                    <ActivityIndicator size="small" color="#FF3B30" />
                    <Text style={[styles.recordingHint, { color: "#FF3B30", marginTop: 0 }]}>Transcribing…</Text>
                  </View>
                ) : (
                  /* Input + mic button when not recording */
                  <View style={styles.kwInputRow}>
                    <View style={[styles.inputWrap, styles.kwInputFlex, { backgroundColor: colors.background, borderColor: "#FF3B3080" }]}>
                      <Feather name="mic" size={14} color="#FF3B30" style={styles.inputIcon} />
                      <TextInput
                        style={[styles.input, { color: colors.foreground }]}
                        placeholder="Trigger word (e.g. help, hamdard)"
                        placeholderTextColor={colors.mutedForeground}
                        value={kwDraft}
                        onChangeText={setKwDraft}
                        autoCapitalize="none"
                        returnKeyType="done"
                        onSubmitEditing={saveKw}
                      />
                    </View>
                    <TouchableOpacity
                      style={[styles.recordBtn, { backgroundColor: "#FF3B3020" }]}
                      onPress={startKwRecording}
                      activeOpacity={0.75}
                    >
                      <Feather name="mic" size={18} color="#FF3B30" />
                    </TouchableOpacity>
                  </View>
                )}

                <View style={styles.editActions}>
                  <TouchableOpacity style={[styles.editBtn, { backgroundColor: colors.muted }]} onPress={cancelKwEdit} activeOpacity={0.7}>
                    <Text style={[styles.editBtnText, { color: colors.foreground }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.editBtn, { backgroundColor: "#FF3B30", opacity: (savingKw || kwRecording || kwTranscribing) ? 0.5 : 1 }]}
                    onPress={saveKw}
                    disabled={savingKw || kwRecording || kwTranscribing}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.editBtnText, { color: "#fff" }]}>{savingKw ? "Saving…" : "Save"}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}
      </View>

      {/* ── Speed-dial hotkeys ────────────────────────────────────────── */}
      <View style={styles.infoBox}>
        <Feather name="info" size={14} color={colors.mutedForeground} />
        <Text style={[styles.infoText, { color: colors.mutedForeground }]}>
          On the calculator, type a digit (1–9, 0) then press{" "}
          <Text style={{ fontWeight: "700" as const }}>+/−</Text> to instantly
          call the number assigned to that key.
        </Text>
      </View>

      {DIGITS.map((key) => {
        const mapping = getMapping(key);
        const isEditing = editing === key;
        return (
          <View key={key} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, isEditing && { borderColor: colors.primary }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.keyBadge, { backgroundColor: colors.muted }]}>
                <Text style={[styles.keyLabel, { color: colors.foreground }]}>{key}</Text>
              </View>
              {mapping && !isEditing ? (
                <View style={styles.mappingInfo}>
                  <View style={styles.mappingText}>
                    {mapping.label ? <Text style={[styles.label, { color: colors.foreground }]} numberOfLines={1}>{mapping.label}</Text> : null}
                    <Text style={[styles.phone, { color: colors.mutedForeground }]} numberOfLines={1}>{mapping.phoneNumber}</Text>
                  </View>
                  <View style={styles.actions}>
                    <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.primary + "20" }]} onPress={() => testCall(mapping.phoneNumber)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Feather name="phone" size={14} color={colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.muted }]} onPress={() => openEdit(key)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Feather name="edit-2" size={14} color={colors.foreground} />
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.destructive + "20" }]} onPress={() => handleRemove(key)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Feather name="trash-2" size={14} color={colors.destructive} />
                    </TouchableOpacity>
                  </View>
                </View>
              ) : !isEditing ? (
                <TouchableOpacity style={[styles.assignBtn, { borderColor: colors.border }]} onPress={() => openEdit(key)} activeOpacity={0.7}>
                  <Feather name="plus" size={14} color={colors.mutedForeground} />
                  <Text style={[styles.assignText, { color: colors.mutedForeground }]}>Assign number</Text>
                </TouchableOpacity>
              ) : null}
            </View>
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
                  <TouchableOpacity style={[styles.editBtn, { backgroundColor: colors.muted }]} onPress={cancelEdit} activeOpacity={0.7}>
                    <Text style={[styles.editBtnText, { color: colors.foreground }]}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.editBtn, styles.editBtnPrimary, { backgroundColor: colors.primary, opacity: saving ? 0.6 : 1 }]} onPress={saveMapping} disabled={saving} activeOpacity={0.7}>
                    <Text style={[styles.editBtnText, { color: "#fff" }]}>{saving ? "Saving…" : "Save"}</Text>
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

  sosCard: { borderRadius: 12, borderWidth: 1.5, padding: 14, gap: 12, marginBottom: 4 },
  sosHeader: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  sosBadge: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  sosTitle: { fontSize: 15, fontWeight: "700" as const, marginBottom: 2 },
  sosSub: { fontSize: 12, lineHeight: 17 },
  sosRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sosPhone: { flex: 1, fontSize: 15, fontWeight: "600" as const },
  sosActions: { flexDirection: "row", gap: 6 },
  divider: { height: 1, marginVertical: 2 },
  kwHint: { fontSize: 12, lineHeight: 17, marginBottom: 4 },
  kwInputRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  kwInputFlex: { flex: 1 },
  recordBtn: {
    width: 46,
    height: 42,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  stopRecordBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#FF3B30",
    borderRadius: 10,
    paddingVertical: 14,
  },
  stopRecordText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600" as const,
  },
  transcribingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  recordingHint: { fontSize: 12, textAlign: "center", marginTop: -4 },

  infoBox: { flexDirection: "row", gap: 8, padding: 12, borderRadius: 10, backgroundColor: "rgba(120,120,128,0.12)", marginBottom: 4, alignItems: "flex-start" },
  infoText: { flex: 1, fontSize: 13, lineHeight: 19 },

  card: { borderRadius: 12, borderWidth: 1, overflow: "hidden" },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14 },
  keyBadge: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  keyLabel: { fontSize: 18, fontWeight: "600" as const },
  mappingInfo: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  mappingText: { flex: 1 },
  label: { fontSize: 14, fontWeight: "600" as const, marginBottom: 1 },
  phone: { fontSize: 13 },
  actions: { flexDirection: "row", gap: 6 },
  actionBtn: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  assignBtn: { flex: 1, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  assignText: { fontSize: 13 },
  editForm: { padding: 12, paddingTop: 0, gap: 8 },
  inputWrap: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, height: 42 },
  inputIcon: { marginRight: 8 },
  input: { flex: 1, fontSize: 14 },
  editActions: { flexDirection: "row", gap: 8, marginTop: 4 },
  editBtn: { flex: 1, height: 40, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  editBtnPrimary: {},
  editBtnText: { fontSize: 14, fontWeight: "600" as const },
  footer: { fontSize: 12, textAlign: "center", marginTop: 8, lineHeight: 18 },
});
