import React from 'react';
import { View, Text, StyleSheet, SafeAreaView } from 'react-native';
import CustomButton from '../components/CustomButton';
import { colors, fontSizes, spacing } from '../theme/colors';

interface Props { onStart: () => void; hasExistingData: boolean; }

export const WelcomeScreen: React.FC<Props> = ({ onStart, hasExistingData }) => (
  <SafeAreaView style={styles.safe}>
    <View style={styles.container}>
      <View style={styles.logoSection}>
        <Text style={styles.logoIcon}>💪</Text>
        <Text style={styles.title}>Body</Text>
        <Text style={styles.subtitle}>你的专属健身饮食助手</Text>
      </View>
      <View style={styles.buttonSection}>
        <CustomButton title={hasExistingData ? '继续使用' : '开始使用'} onPress={onStart} style={styles.startButton} />
      </View>
      <Text style={styles.version}>v0.1.0</Text>
    </View>
  </SafeAreaView>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxl },
  logoSection: { alignItems: 'center', marginBottom: spacing.xxxl * 2 },
  logoIcon: { fontSize: 72, marginBottom: spacing.lg },
  title: { fontSize: fontSizes.xxxl, fontWeight: '700', color: colors.primary, marginBottom: spacing.sm },
  subtitle: { fontSize: fontSizes.md, color: colors.textLight },
  buttonSection: { width: '100%' },
  startButton: { width: '100%' },
  version: { position: 'absolute', bottom: spacing.xxxl, color: colors.textLight, fontSize: fontSizes.xs },
});

export default WelcomeScreen;
