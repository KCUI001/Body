import React from 'react';
import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { colors } from '../../theme/colors';
import { typography, type TypographyVariant } from '../../theme/typography';
import { FigureStyle } from '../../ui';

export type AppTextProps = TextProps & {
  variant?: TypographyVariant;
  tone?: 'ink' | 'muted' | 'blue' | 'red' | 'green' | 'onPrimary';
  tabular?: boolean;
  style?: StyleProp<TextStyle>;
};

const toneMap = {
  ink: colors.ink,
  muted: colors.muted,
  blue: colors.blue,
  red: colors.red,
  green: colors.green,
  onPrimary: colors.onPrimary,
} as const;

export function AppText({
  variant = 'body',
  tone,
  tabular = false,
  style,
  children,
  ...props
}: AppTextProps) {
  const figureFont = React.useContext(FigureStyle);
  const useTabular = tabular || variant === 'heroFigure';
  return (
    <Text
      {...props}
      style={[
        typography[variant],
        useTabular && figureFont,
        tone && { color: toneMap[tone] },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
