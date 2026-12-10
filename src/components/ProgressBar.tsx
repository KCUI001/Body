import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, fontSizes, spacing } from '../theme/colors';

export const ProgressBar: React.FC<{ current: number; total: number }> = ({ current, total }) => {
  const pct = (current / total) * 100;
  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
      <Text style={styles.text}>{current} / {total}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width: '100%', marginBottom: spacing.xl },
  bar: { width: '100%', height: 6, backgroundColor: colors.border, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.primary, borderRadius: 3 },
  text: { color: colors.textLight, fontSize: fontSizes.xs, textAlign: 'center', marginTop: spacing.sm },
});

export default ProgressBar;
