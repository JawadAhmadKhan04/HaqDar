import AsyncStorage from "@react-native-async-storage/async-storage";

const SOS_KEY = "hq_sos_v1";

export async function getSosNumber(): Promise<string | null> {
  try {
    const val = await AsyncStorage.getItem(SOS_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export async function saveSosNumber(number: string): Promise<void> {
  await AsyncStorage.setItem(SOS_KEY, number.trim());
}

export async function deleteSosNumber(): Promise<void> {
  await AsyncStorage.removeItem(SOS_KEY);
}
