import React, { Component, ErrorInfo, ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { colors, fontSizes, spacing } from '../theme/colors';

interface Props { children: ReactNode; }
interface State { hasError: boolean; error?: Error; }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App Error:', error, info);
  }

  handleReset = () => this.setState({ hasError: false, error: undefined });

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.icon}>⚠️</Text>
          <Text style={styles.title}>出现了一点问题</Text>
          <Text style={styles.subtitle}>应用遇到未知错误，请重启试试</Text>
          <TouchableOpacity style={styles.button} onPress={this.handleReset}>
            <Text style={styles.buttonText}>重试</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.xxl, backgroundColor: colors.bg },
  icon: { fontSize: 64, marginBottom: spacing.lg },
  title: { fontSize: fontSizes.xl, fontWeight: '700', color: colors.text, marginBottom: spacing.sm },
  subtitle: { fontSize: fontSizes.sm, color: colors.textLight, marginBottom: spacing.xxl, textAlign: 'center' },
  button: { paddingVertical: spacing.lg, paddingHorizontal: spacing.xxxl, backgroundColor: colors.primary, borderRadius: 10 },
  buttonText: { color: colors.white, fontSize: fontSizes.md, fontWeight: '600' },
});

export default ErrorBoundary;
