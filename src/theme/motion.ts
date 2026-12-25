import { Platform } from 'react-native';
import { Easing } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

export const EASE_OUT_R = Easing.bezier(0.23, 1, 0.32, 1);
export const EASE_IN_OUT_R = Easing.bezier(0.77, 0, 0.175, 1);
export const EASE_SHEET_R = Easing.bezier(0.32, 0.72, 0, 1);

export const DURATION = {
  pressIn: 90,
  pressOut: 140,
  fast: 150,
  base: 220,
  sheet: 280,
} as const;

export const SPRING_SNAPPY = {
  duration: 240,
  dampingRatio: 0.88,
} as const;

export const SPRING_SHEET = {
  duration: 300,
  dampingRatio: 0.84,
} as const;

export function projectVelocity(velocity: number, decelerationRate = 0.998): number {
  'worklet';
  return ((velocity / 1000) * decelerationRate) / (1 - decelerationRate);
}

export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  'worklet';
  if (dimension <= 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'warning';

export function triggerHaptic(kind: HapticKind = 'selection', skip = false) {
  if (skip || Platform.OS === 'web') return;
  try {
    switch (kind) {
      case 'selection':
        void Haptics.selectionAsync().catch(() => {});
        break;
      case 'light':
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        break;
      case 'medium':
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        break;
      case 'success':
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        break;
      case 'warning':
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        break;
    }
  } catch {
    // Ignore unsupported hardware or silent system settings
  }
}
