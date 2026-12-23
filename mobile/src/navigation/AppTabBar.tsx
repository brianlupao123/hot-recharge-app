import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useHotTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Tokens } from '../theme/tokens';
import { Icon, type IconName } from '../components/ui/Icon';
import { ConfirmDialog } from '../components/ui/Dialog';
import { MORE_ROUTES, MORE_ROUTE_NAMES, PRIMARY_TABS, SIDEBAR_WIDTH } from './navItems';

interface Props extends BottomTabBarProps {
  sidebar: boolean;
  bottomInset: number;
}

/**
 * One navigation bar for every screen size.
 * Phones: Home, ZESA, Airtime, Vault and More along the bottom, each at least 48 dp tall.
 * Web at 1024 px or wider: a fixed 248 px sidebar with every destination and Sign out.
 */
export function AppTabBar({ state, navigation, sidebar, bottomInset }: Props) {
  const { colors } = useHotTheme();
  const { logout } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const current = state.routes[state.index]?.name;

  const go = (name: string) => {
    const route = state.routes.find(item => item.name === name);
    if (!route) return;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!event.defaultPrevented) navigation.navigate(route.name as never);
  };

  const signOutDialog = (
    <ConfirmDialog
      visible={confirming}
      title="Sign out?"
      message="You will need your phone number and PIN to sign in again. Tokens saved in your Vault stay on this phone."
      confirmLabel="Sign out"
      tone="danger"
      onCancel={() => setConfirming(false)}
      onConfirm={() => { setConfirming(false); void logout(); }}
    />
  );

  if (sidebar) {
    const Item = ({ name, label, icon }: { name: string; label: string; icon: IconName }) => {
      const active = current === name;
      return (
        <Pressable
          key={name}
          onPress={() => go(name)}
          accessibilityRole="link"
          accessibilityLabel={label}
          accessibilityState={{ selected: active }}
          {...(active ? ({ 'aria-current': 'page' } as object) : {})}
          style={({ pressed }) => ({
            minHeight: 48,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 12,
            borderRadius: Tokens.radii.sm,
            borderLeftWidth: 3,
            borderLeftColor: active ? colors.accent : 'transparent',
            backgroundColor: active ? colors.accentSubtle : pressed ? colors.surfaceHighlight : 'transparent'
          })}
        >
          <Icon name={icon} size={20} color={active ? colors.accent : colors.textSecondary} />
          <Text style={{ fontSize: 16, fontWeight: active ? '800' : '600', color: active ? colors.accent : colors.textPrimary }}>{label}</Text>
        </Pressable>
      );
    };
    return (
      <View
        accessibilityRole={Platform.OS === 'web' ? ('navigation' as never) : undefined}
        accessibilityLabel="Main menu"
        style={{ width: SIDEBAR_WIDTH, backgroundColor: colors.surface, borderRightWidth: 1, borderRightColor: colors.surfaceBorder, paddingTop: 20, paddingBottom: 16 }}
      >
        <Text style={{ fontSize: 22, fontWeight: '900', color: colors.hotRed, paddingHorizontal: 20, marginBottom: 16 }}>
          HOT<Text style={{ color: colors.textPrimary }}>recharge</Text>
        </Text>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, gap: 4 }}>
          {PRIMARY_TABS.map(tab => <Item key={tab.name} {...tab} />)}
          <View style={{ height: 1, backgroundColor: colors.surfaceBorder, marginVertical: 8 }} />
          {MORE_ROUTES.map(route => <Item key={route.name} {...route} />)}
        </ScrollView>
        <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
          <Pressable
            onPress={() => setConfirming(true)}
            accessibilityRole="button"
            accessibilityLabel="Sign out"
            style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, borderRadius: Tokens.radii.sm, borderWidth: 1, borderColor: colors.controlBorder }}
          >
            <Icon name="logout" size={20} color={colors.dangerText} />
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.dangerText }}>Sign out</Text>
          </Pressable>
        </View>
        {signOutDialog}
      </View>
    );
  }

  const phoneTabs: Array<{ name: string; label: string; icon: IconName }> = [...PRIMARY_TABS, { name: 'More', label: 'More', icon: 'more' }];
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        backgroundColor: colors.surfaceElevated,
        borderTopWidth: 1,
        borderTopColor: colors.surfaceBorder,
        paddingTop: 6,
        paddingBottom: bottomInset
      }}
    >
      {phoneTabs.map(tab => {
        const active = tab.name === 'More' ? current === 'More' || MORE_ROUTE_NAMES.includes(current ?? '') : current === tab.name;
        return (
          <Pressable
            key={tab.name}
            onPress={() => go(tab.name)}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
            style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 }}
          >
            <View style={{ width: 46, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
              backgroundColor: active ? colors.accentSubtle : 'transparent', borderWidth: active ? 2 : 0, borderColor: colors.accent }}>
              <Icon name={tab.icon} size={20} color={active ? colors.accent : colors.textMuted} />
            </View>
            <Text style={{ fontSize: 14, fontWeight: active ? '800' : '600', color: active ? colors.accent : colors.textMuted }}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
