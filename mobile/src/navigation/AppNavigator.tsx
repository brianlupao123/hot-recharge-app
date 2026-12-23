import { useHotTheme } from '../context/ThemeContext';
import React from 'react';
import { Platform, Text, TouchableOpacity, View, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useResponsive } from '../hooks/useResponsive';
import { Icon } from '../components/ui/Icon';
import { SCREEN_COPY } from '../copy/plainWords';
import { AppTabBar } from './AppTabBar';
import { SIDEBAR_BREAKPOINT } from './navItems';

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
import MoreScreen from '../screens/MoreScreen';
import SettingsScreen from '../screens/SettingsScreen';
import ManualScreen from '../screens/ManualScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

/**
 * The signed-in app is one tab navigator so the phone bar and the web sidebar share the same screens.
 * Phones show Home, ZESA, Airtime, Vault and More; the other screens open from More and are hidden from the bar.
 */
function MainTabs() {
  const { colors: palette } = useHotTheme();
  const { width } = useResponsive();
  const insets = useSafeAreaInsets();
  const sidebar = Platform.OS === 'web' && width >= SIDEBAR_BREAKPOINT;
  const bottomInset = Math.max(insets.bottom, 10);

  const secondary = (title: string) => ({ navigation }: { navigation: { navigate: (name: string) => void } }) => ({
    title,
    headerTitle: title,
    headerLeft: sidebar
      ? undefined
      : () => (
          <TouchableOpacity
            onPress={() => navigation.navigate('More')}
            accessibilityRole="button"
            accessibilityLabel="Back to More"
            style={styles.backBtn}
          >
            <Icon name="arrowLeft" size={20} color={palette.accent} />
            <Text style={[styles.backBtnText, { color: palette.accent }]}>More</Text>
          </TouchableOpacity>
        )
  });

  return (
    <Tab.Navigator
      backBehavior="history"
      tabBar={(props) => <AppTabBar {...props} sidebar={sidebar} bottomInset={bottomInset} />}
      screenOptions={{
        tabBarPosition: sidebar ? 'left' : 'bottom',
        headerStyle: { backgroundColor: palette.background },
        headerTitleStyle: { fontWeight: '800', color: palette.textPrimary, fontSize: 18 },
        headerShadowVisible: false
      }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: SCREEN_COPY.home.title, headerTitle: 'HOT Recharge' }} />
      <Tab.Screen name="ZESA" component={ZesaScreen} options={{ title: SCREEN_COPY.zesa.title, headerTitle: SCREEN_COPY.zesa.title }} />
      <Tab.Screen name="Airtime" component={AirtimeScreen} options={{ title: SCREEN_COPY.airtime.title, headerTitle: SCREEN_COPY.airtime.title }} />
      <Tab.Screen name="Vault" component={VaultScreen} options={{ title: SCREEN_COPY.vault.title, headerTitle: SCREEN_COPY.vault.title }} />
      <Tab.Screen name="More" component={MoreScreen} options={{ title: SCREEN_COPY.more.title, headerTitle: SCREEN_COPY.more.title }} />

      <Tab.Screen name="Wallet" component={WalletScreen} options={secondary(SCREEN_COPY.wallet.title)} />
      <Tab.Screen name="Utilities" component={UtilitiesScreen} options={secondary(SCREEN_COPY.utilities.title)} />
      <Tab.Screen name="Fleet" component={MeterFleetScreen} options={secondary(SCREEN_COPY.fleet.title)} />
      <Tab.Screen name="Analytics" component={AnalyticsScreen} options={secondary(SCREEN_COPY.analytics.title)} />
      <Tab.Screen name="Agent" component={AgentScreen} options={secondary(SCREEN_COPY.agent.title)} />
      <Tab.Screen name="Catalog" component={DynamicCatalogScreen} options={secondary(SCREEN_COPY.catalog.title)} />
      <Tab.Screen name="Manual" component={ManualScreen} options={secondary(SCREEN_COPY.manual.title)} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={secondary(SCREEN_COPY.settings.title)} />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  return (
    <Stack.Navigator initialRouteName={user ? 'MainTabs' : 'Landing'} screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Landing" component={LandingScreen} options={{ title: 'HOT Recharge Zimbabwe' }} />
      <Stack.Screen name="Login" component={LoginScreen} options={{ title: 'Sign In' }} />
      <Stack.Screen name="MainTabs" component={MainTabs} />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    marginLeft: 8,
    paddingRight: 16,
    minHeight: 48,
    minWidth: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  backBtnText: {
    fontSize: 16,
    fontWeight: '800'
  }
});
