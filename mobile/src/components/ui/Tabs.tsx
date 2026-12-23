import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { Tokens } from '../../theme/tokens';

export interface TabItemProps {
  id: string;
  label: string;
  icon?: React.ReactNode;
  active?: boolean;
  onPress?: () => void;
}

export function TabItem({ label, icon, active, onPress }: TabItemProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!active }}
      accessibilityLabel={label}
      style={[styles.tabItem, active && styles.activeTabItem]}
    >
      {icon && <View style={styles.tabIcon}>{icon}</View>}
      <Text style={[styles.tabLabel, active && styles.activeTabLabel]}>{label}</Text>
    </TouchableOpacity>
  );
}

export interface TabsProps {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tabs?: Array<{ id: string; label: string; icon?: React.ReactNode }>;
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
}

export function Tabs({ tabs, activeTab, onTabChange, children, style }: TabsProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  if (tabs && onTabChange) {
    return (
      <View style={[styles.tabContainer, style]}>
        {tabs.map((tab) => (
          <TabItem
            key={tab.id}
            id={tab.id}
            label={tab.label}
            icon={tab.icon}
            active={activeTab === tab.id}
            onPress={() => onTabChange(tab.id)}
          />
        ))}
      </View>
    );
  }

  return <View style={[styles.tabContainer, style]}>{children}</View>;
}

Tabs.Item = TabItem;

const createStyles = (palette: HotPalette) => StyleSheet.create({
  tabContainer: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: palette.surfaceBorder,
    marginBottom: Tokens.spacing.lg
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Tokens.spacing.md,
    minHeight: 48,
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
    gap: Tokens.spacing.xs
  },
  activeTabItem: {
    borderBottomColor: palette.accent
  },
  tabIcon: {
    marginRight: 4
  },
  tabLabel: {
    fontSize: Tokens.typography.body.fontSize,
    fontWeight: '600',
    color: palette.textMuted
  },
  activeTabLabel: {
    color: palette.accent,
    fontWeight: '800'
  }
});
