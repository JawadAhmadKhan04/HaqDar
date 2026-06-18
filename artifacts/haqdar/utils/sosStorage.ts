import AsyncStorage from "@react-native-async-storage/async-storage";

const SOS_KEY = "hq_sos_v1";
const SOS_KW_KEY = "hq_sos_kw_v1";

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

export async function getSosKeyword(): Promise<string | null> {
  try {
    const val = await AsyncStorage.getItem(SOS_KW_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export async function saveSosKeyword(keyword: string): Promise<void> {
  await AsyncStorage.setItem(SOS_KW_KEY, keyword.trim());
}

export async function deleteSosKeyword(): Promise<void> {
  await AsyncStorage.removeItem(SOS_KW_KEY);
}
