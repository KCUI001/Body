import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import AppNavigator from './src/navigation/AppNavigator';
import { ErrorBoundary } from './src/components/ErrorBoundary';

export default function App() {
  const [ready, error] = useFonts({ Manrope: Manrope_800ExtraBold });
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <ErrorBoundary>{(ready || error) && <AppNavigator />}</ErrorBoundary>
    </SafeAreaProvider>
  );
}
