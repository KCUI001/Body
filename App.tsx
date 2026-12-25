import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { enableManrope, figures, FigureStyle } from './src/ui';
import AppNavigator from './src/navigation/AppNavigator';
import { ErrorBoundary } from './src/components/ErrorBoundary';

export default function App() {
  const [ready] = useFonts({ Manrope: Manrope_800ExtraBold });
  const [style, setStyle] = React.useState(figures);
  React.useLayoutEffect(() => {
    if (ready) setStyle(enableManrope());
  }, [ready]);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <ErrorBoundary>
          <FigureStyle.Provider value={style}>
            <AppNavigator />
          </FigureStyle.Provider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
