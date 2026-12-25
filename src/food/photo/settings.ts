import AsyncStorage from '@react-native-async-storage/async-storage';

// Stored outside @body:member:* shards and never exported in member JSON files.
export const VISION_SETTINGS_KEY = '@body:settings:vision:v1';

export type VisionProvider = 'gemini' | 'openai';

export type VisionConfig = {
  consented: boolean;
  provider: VisionProvider;
  apiKey: string;
  endpoint: string;
  model: string;
};

export const defaultVisionConfig = (): VisionConfig => ({
  consented: false,
  provider: 'gemini',
  apiKey: '',
  endpoint: '',
  model: 'gemini-2.5-flash',
});

export async function loadVisionConfig(): Promise<VisionConfig> {
  try {
    const raw = await AsyncStorage.getItem(VISION_SETTINGS_KEY);
    if (!raw) return defaultVisionConfig();
    const parsed = JSON.parse(raw);
    return {
      consented: Boolean(parsed?.consented),
      provider: parsed?.provider === 'openai' ? 'openai' : 'gemini',
      apiKey: typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '',
      endpoint: typeof parsed?.endpoint === 'string' ? parsed.endpoint.trim() : '',
      model:
        typeof parsed?.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : parsed?.provider === 'openai'
            ? 'gpt-4o-mini'
            : 'gemini-2.5-flash',
    };
  } catch {
    return defaultVisionConfig();
  }
}

export async function saveVisionConfig(config: VisionConfig): Promise<void> {
  await AsyncStorage.setItem(VISION_SETTINGS_KEY, JSON.stringify(config));
}

export async function clearVisionConfig(): Promise<void> {
  await AsyncStorage.removeItem(VISION_SETTINGS_KEY);
}
