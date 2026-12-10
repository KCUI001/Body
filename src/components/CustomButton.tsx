import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { colors, fontSizes, spacing, borderRadius } from '../theme/colors';

interface Props {
  title: string; type?: 'primary' | 'secondary';
  onPress: () => void; disabled?: boolean;
  style?: ViewStyle; textStyle?: TextStyle;
}

export const CustomButton: React.FC<Props> = ({ title, type = 'primary', onPress, disabled = false, style, textStyle }) => {
  const isPrimary = type === 'primary';
  return (
    <TouchableOpacity
      style={[
        styles.container,
        isPrimary && styles.primary,
        !isPrimary && styles.secondary,
        disabled && styles.disabled,
        style,
      ]}
      onPress={onPress} activeOpacity={0.8} disabled={disabled}
    >
      <Text style={[styles.text, isPrimary && styles.primaryText, !isPrimary && styles.secondaryText, textStyle]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.lg, paddingHorizontal: spacing.xxxl,
    borderRadius: borderRadius.sm, alignItems: 'center', justifyContent: 'center',
  },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.border },
  disabled: { opacity: 0.5 },
  text: { fontSize: fontSizes.md, fontWeight: '600' },
  primaryText: { color: colors.white },
  secondaryText: { color: colors.secondary },
});

export default CustomButton;
