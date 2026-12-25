import { Platform, type TextStyle } from 'react-native';
import { colors } from './colors';

export const monoFont = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

// Strict 6-tier semantic typography ramp to eliminate small-text clutter
export const typography = {
  display: {
    fontSize: 34,
    lineHeight: 42,
    fontWeight: '800',
    color: colors.ink,
  },
  heroFigure: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: '800',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  pageTitle: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: '700',
    color: colors.ink,
  },
  cardTitle: {
    fontSize: 18,
    lineHeight: 25,
    fontWeight: '700',
    color: colors.ink,
  },
  bodyStrong: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600',
    color: colors.ink,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
    color: colors.ink,
  },
  meta: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
    color: colors.muted,
  },
  badge: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.muted,
  },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;
