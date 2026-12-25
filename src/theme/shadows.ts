import { Platform, type ViewStyle } from 'react-native';
import { colors } from './colors';

export const shadows: Record<'card' | 'raised' | 'popover', ViewStyle> = {
  card: {
    shadowColor: colors.ink,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
    ...(Platform.OS === 'web' && {
      boxShadow: '0 1px 3px rgba(24,35,59,0.04), 0 4px 12px rgba(24,35,59,0.03)',
    }),
  },
  raised: {
    shadowColor: colors.ink,
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
    overflow: 'visible',
    ...(Platform.OS === 'web' && {
      boxShadow: '0 2px 6px rgba(24,35,59,0.04), 0 10px 26px rgba(24,35,59,0.07)',
    }),
  },
  popover: {
    shadowColor: '#101622',
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
    ...(Platform.OS === 'web' && {
      boxShadow: '0 6px 24px rgba(16,22,34,0.22)',
    }),
  },
};
