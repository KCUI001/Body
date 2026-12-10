import AsyncStorage from '@react-native-async-storage/async-storage';

const USER_DATA_KEY = '@fitlife:user_data';

export interface UserData {
  gender: 'male' | 'female' | '';
  height: string; weight: string; age: string;
  goal: string; frequency: string; diet: string;
}

export async function saveUserData(data: UserData): Promise<void> {
  try { await AsyncStorage.setItem(USER_DATA_KEY, JSON.stringify(data)); }
  catch (e) { console.error('save error:', e); }
}

export async function loadUserData(): Promise<UserData | null> {
  try { const j = await AsyncStorage.getItem(USER_DATA_KEY); return j ? JSON.parse(j) : null; }
  catch (e) { console.error('load error:', e); return null; }
}

export async function clearUserData(): Promise<void> {
  try { await AsyncStorage.removeItem(USER_DATA_KEY); }
  catch (e) { console.error('clear error:', e); }
}
