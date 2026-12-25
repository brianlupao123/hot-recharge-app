import React from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MD3LightTheme, PaperProvider } from 'react-native-paper';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { CustomDarkTheme } from './src/theme/theme';
import { ThemeProvider, useHotTheme } from './src/context/ThemeContext';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { WalletProvider } from './src/context/WalletContext';
import { ToastProvider } from './src/context/ToastContext';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import AppNavigator from './src/navigation/AppNavigator';
import { buildLinking } from './src/navigation/linking';

function NavShell() {
  const { mode, colors } = useHotTheme();
  const { sessionReset, user, isLoading } = useAuth();
  const sunlight = mode === 'sunlight';
  const navigation = sunlight ? DefaultTheme : DarkTheme;

  // Wait for the saved session to load before reading the web address, so a signed-in visitor lands on the page they asked for.
  if (isLoading) return <View style={{ flex: 1, width: '100%', backgroundColor: colors.background }} />;

  return (
    <View style={{ flex: 1, width: '100%', backgroundColor: colors.background }}>
      <NavigationContainer
        key={sessionReset}
        linking={buildLinking(Boolean(user))}
        documentTitle={{
          formatter: (options, route) => {
            const title = options?.title ?? route?.name;
            if (!title || title === 'Landing' || title === 'HOT Recharge Zimbabwe') {
              return 'HOT Recharge Zimbabwe';
            }
            return `${title} — HOT Recharge Zimbabwe`;
          }
        }}
        theme={{ ...navigation, colors: { ...navigation.colors, primary: colors.accent,
          background: colors.background, card: colors.surface, text: colors.textPrimary, border: colors.surfaceBorder } }}>
        <StatusBar style={sunlight ? 'dark' : 'light'} />
        <AppNavigator />
      </NavigationContainer>
    </View>
  );
}

function ThemedApp() {
  const { mode, colors } = useHotTheme();
  const sunlight = mode === 'sunlight';
  const paper = sunlight ? MD3LightTheme : CustomDarkTheme;

  return (
    <PaperProvider theme={{ ...paper, colors: { ...paper.colors, primary: colors.primary, background: colors.background,
      surface: colors.surface, onSurface: colors.textPrimary, onSurfaceVariant: colors.textSecondary } }}>
      <ErrorBoundary>
        <AuthProvider>
          <WalletProvider>
            <ToastProvider>
              <NavShell />
            </ToastProvider>
          </WalletProvider>
        </AuthProvider>
      </ErrorBoundary>
    </PaperProvider>
  );
}

export default function App() {
  return <SafeAreaProvider><ThemeProvider><ThemedApp /></ThemeProvider></SafeAreaProvider>;
}
