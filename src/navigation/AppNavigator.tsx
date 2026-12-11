import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import WelcomeScreen from '../screens/WelcomeScreen';
import SetupScreen from '../screens/SetupScreen';
import CompleteScreen from '../screens/CompleteScreen';
import PlanScreen from '../screens/PlanScreen';
import { useUserStore } from '../store/userStore';

export type RootStackParamList = {
  Welcome: undefined;
  Setup: undefined;
  Complete: undefined;
  Plan: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  const { isSetupComplete, loadSavedData, resetData } = useUserStore();

  useEffect(() => { loadSavedData(); }, [loadSavedData]);

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F8FAFC' } }} initialRouteName="Welcome">
        <Stack.Screen name="Welcome">
          {(props) => (
            <WelcomeScreen
              hasExistingData={isSetupComplete}
              onStart={() => { resetData(); props.navigation.navigate('Setup'); }}
            />
          )}
        </Stack.Screen>
        <Stack.Screen name="Setup" component={SetupScreen} />
        <Stack.Screen name="Complete" component={CompleteScreen} />
        <Stack.Screen name="Plan" component={PlanScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
