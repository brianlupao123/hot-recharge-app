import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../theme/theme';
import { useAuth } from '../context/AuthContext';

import LandingScreen from '../screens/LandingScreen';
import LoginScreen from '../screens/LoginScreen';
import DashboardScreen from '../screens/DashboardScreen';
import ZesaScreen from '../screens/ZesaScreen';
import AirtimeScreen from '../screens/AirtimeScreen';
import VaultScreen from '../screens/VaultScreen';
import WalletScreen from '../screens/WalletScreen';
import MeterFleetScreen from '../screens/MeterFleetScreen';
import AnalyticsScreen from '../screens/AnalyticsScreen';
import AgentScreen from '../screens/AgentScreen';
import UtilitiesScreen from '../screens/UtilitiesScreen';
import DynamicCatalogScreen from '../screens/DynamicCatalogScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function TabIconBadge({ symbol, focused }: { symbol: string; focused: boolean }) {
  return (
    <View style={[styles.iconPill, focused && styles.iconPillFocused]}>
      <Text style={styles.iconGlyph}>{symbol}</Text>
    </View>
  );
}

function BottomTabs({ navigation }: any) {
  const { colors: palette } = useHotTheme();
  const { logout } = useAuth();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 10);

  return (
    <Tab.Navigator
      screenOptions={{
        headerStyle: {
          backgroundColor: palette.background
        },
        headerTitleStyle: {
          fontWeight: '900',
          color: palette.hotRed,
          fontSize: 17
        },
        headerRight: () => (
          <TouchableOpacity
            onPress={async () => {
              await logout();
              navigation.reset({ index: 0, routes: [{ name: 'Landing' }] });
            }}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            style={[styles.signOutBtn, { backgroundColor: palette.surfaceElevated, borderColor: palette.surfaceBorderStrong }]}
          >
            <Text style={[styles.signOutText, { color: palette.alertRed }]}>Sign Out</Text>
          </TouchableOpacity>
        ),
        tabBarStyle: {
          backgroundColor: palette.surfaceElevated,
          borderTopColor: palette.surfaceBorder,
          borderTopWidth: 1,
          height: 62 + bottomInset,
          paddingBottom: bottomInset,
          paddingTop: 6
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginTop: 2
        },
        tabBarActiveTintColor: palette.hotRed,
        tabBarInactiveTintColor: palette.textMuted
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'Home',
          headerTitle: 'HOT RECHARGE',
          tabBarIcon: ({ focused }) => <TabIconBadge symbol="🏠" focused={focused} />
        }}
      />
      <Tab.Screen
        name="ZESA"
        component={ZesaScreen}
        options={{
          title: 'ZESA',
          headerTitle: 'ZETDC PREPAID ELECTRICITY',
          tabBarIcon: ({ focused }) => <TabIconBadge symbol="⚡" focused={focused} />
        }}
      />
      <Tab.Screen
        name="Airtime"
        component={AirtimeScreen}
        options={{
          title: 'Airtime',
          headerTitle: 'AIRTIME & DATA BUNDLES',
          tabBarIcon: ({ focused }) => <TabIconBadge symbol="📱" focused={focused} />
        }}
      />
      <Tab.Screen
        name="Vault"
        component={VaultScreen}
        options={{
          title: 'Vault',
          headerTitle: 'OFFLINE TOKEN VAULT',
          tabBarIcon: ({ focused }) => <TabIconBadge symbol="🔒" focused={focused} />
        }}
      />
      <Tab.Screen
        name="Wallet"
        component={WalletScreen}
        options={{
          title: 'Wallet',
          headerTitle: 'MULTI-CURRENCY WALLET',
          tabBarIcon: ({ focused }) => <TabIconBadge symbol="💳" focused={focused} />
        }}
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { colors: palette } = useHotTheme();
  const { user, isLoading, sessionReset } = useAuth();
  if (isLoading) return null;
  return (
    <Stack.Navigator
      key={sessionReset}
      initialRouteName={user ? "MainTabs" : "Landing"}
      screenOptions={({ navigation }) => ({
        headerStyle: {
          backgroundColor: palette.background
        },
        headerTintColor: palette.hotRed,
        headerTitleStyle: {
          fontWeight: '800',
          color: palette.textPrimary
        },
        headerBackVisible: false,
        headerLeft: ({ canGoBack }) =>
          canGoBack ? (
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={styles.backBtn}
            >
              <Text style={[styles.backBtnText, { color: palette.hotRed }]}>← Back</Text>
            </TouchableOpacity>
          ) : null
      })}
    >
      {/* 1. Onboarding & Landing */}
      <Stack.Screen
        name="Landing"
        component={LandingScreen}
        options={{ headerShown: false, title: 'HOT Recharge Zimbabwe' }}
      />

      {/* 2. Authentication & Quick Profiles */}
      <Stack.Screen
        name="Login"
        component={LoginScreen}
        options={{ headerShown: false, title: 'Sign In' }}
      />

      {/* 3. Main Dashboard & Core Services */}
      <Stack.Screen
        name="MainTabs"
        component={BottomTabs}
        options={{ headerShown: false }}
      />

      {/* 4. Enterprise & Dynamic V3 Subsystems */}
      <Stack.Screen
        name="Fleet"
        component={MeterFleetScreen}
        options={{
          title: 'Multi-Meter Fleet Manager'
        }}
      />
      <Stack.Screen
        name="Analytics"
        component={AnalyticsScreen}
        options={{
          title: 'Financial Reports & Tax Invoices'
        }}
      />
      <Stack.Screen
        name="Agent"
        component={AgentScreen}
        options={{
          title: 'Reseller Agent Console'
        }}
      />
      <Stack.Screen
        name="Utilities"
        component={UtilitiesScreen}
        options={{
          title: 'TelOne & Nyaradzo Payments'
        }}
      />
      <Stack.Screen
        name="Catalog"
        component={DynamicCatalogScreen}
        options={{
          title: 'Dynamic HOT V3 Catalog'
        }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  signOutBtn: {
    marginRight: 14,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1
  },
  signOutText: {
    fontSize: 11,
    fontWeight: '700'
  },
  backBtn: {
    paddingVertical: 8,
    paddingRight: 16,
    minHeight: 44,
    justifyContent: 'center'
  },
  backBtnText: {
    fontSize: 15,
    fontWeight: '800'
  },
  iconPill: {
    width: 46,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center'
  },
  iconPillFocused: {
    backgroundColor: 'rgba(229, 25, 55, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(229, 25, 55, 0.45)'
  },
  iconGlyph: {
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center'
  }
});
