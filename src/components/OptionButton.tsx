import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { colors, fontSizes, spacing, borderRadius } from '../theme/colors';

interface OptionButtonProps {
  icon?: string; label: string; description?: string;
  selected?: boolean; onPress: () => void;
}

export const OptionButton: React.FC<OptionButtonProps> = ({ icon, label, description, selected = false, onPress }) => (
  <TouchableOpacity
    style={[styles.container, selected && styles.containerSelected]}
    onPress={onPress} activeOpacity={0.7}
  >
    {icon && <Text style={styles.icon}>{icon}</Text>}
    <Text style={[styles.label, selected && styles.labelSelected]}>{label}</Text>
    {description && <Text style={styles.description}>{description}</Text>}
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.lg, paddingHorizontal: spacing.xl,
    backgroundColor: colors.cardBg, borderWidth: 2, borderColor: colors.border,
    borderRadius: borderRadius.sm, marginBottom: spacing.md,
  },
  containerSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  icon: { fontSize: 28, marginBottom: spacing.sm },
  label: { fontSize: fontSizes.md, fontWeight: '600', color: colors.text },
  labelSelected: { color: colors.primary },
  description: { fontSize: fontSizes.sm, color: colors.textLight, marginTop: spacing.xs },
});

export default OptionButton;
