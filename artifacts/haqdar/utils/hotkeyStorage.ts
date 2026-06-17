import AsyncStorage from "@react-native-async-storage/async-storage";

const HOTKEY_KEY = "hq_hk_v1";

export interface HotkeyMapping {
  key: string;
  phoneNumber: string;
  label: string;
}

export async function getHotkeys(): Promise<HotkeyMapping[]> {
  try {
    const raw = await AsyncStorage.getItem(HOTKEY_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as HotkeyMapping[];
  } catch {
    return [];
  }
}

export async function saveHotkey(mapping: HotkeyMapping): Promise<void> {
  const all = await getHotkeys();
  const idx = all.findIndex((h) => h.key === mapping.key);
  if (idx >= 0) {
    all[idx] = mapping;
  } else {
    all.push(mapping);
  }
  await AsyncStorage.setItem(HOTKEY_KEY, JSON.stringify(all));
}

export async function deleteHotkey(key: string): Promise<void> {
  const all = await getHotkeys();
  const filtered = all.filter((h) => h.key !== key);
  await AsyncStorage.setItem(HOTKEY_KEY, JSON.stringify(filtered));
}

export async function clearAllHotkeys(): Promise<void> {
  await AsyncStorage.removeItem(HOTKEY_KEY);
}
