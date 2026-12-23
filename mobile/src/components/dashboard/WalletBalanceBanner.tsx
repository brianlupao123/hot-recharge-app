import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text } from 'react-native';
import { Card, Button, FieldTip } from '../ui';
import { UserProfile, CurrencyType, StockAccountBalance } from '../../types';
import { tabularNums } from '../../theme/tokens';
import { useResponsive } from '../../hooks/useResponsive';
import { HELP, NEUTRAL, formatUsd, formatZig } from '../../copy/plainWords';
import { useDashboardStyles } from './dashboard.styles';

export interface WalletBalanceBannerProps {
  user: UserProfile | null;
  currency: CurrencyType;
  balanceUsd: number;
  balanceZig: number;
  stockAccounts?: StockAccountBalance[];
  onDepositPress: () => void;
}

/** Wallet hero. The one primary button on Home lives here. */
export function WalletBalanceBanner({
  user,
  currency,
  balanceUsd,
  balanceZig,
  stockAccounts,
  onDepositPress
}: WalletBalanceBannerProps) {
  const { colors: palette } = useHotTheme();
  const { width } = useResponsive();
  const dashboardStyles = useDashboardStyles();
  const narrow = width < 480;
  const holder = user?.fullName || user?.name || NEUTRAL;

  return (
    <Card style={dashboardStyles.balanceCard}>
      <Card.Content>
        <View style={[dashboardStyles.balanceRow, narrow ? { flexDirection: 'column', alignItems: 'stretch', gap: 12 } : null]}>
          <View style={{ flex: 1, paddingRight: narrow ? 0 : 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={dashboardStyles.balanceLabel}>Wallet balance</Text>
              <FieldTip title={HELP.stockAccounts.title}>{HELP.stockAccounts.body}</FieldTip>
            </View>
            <Text style={[dashboardStyles.balanceAmount, tabularNums]}>
              {currency === 'USD' ? formatUsd(balanceUsd) : formatZig(balanceZig)}
            </Text>
          </View>
          <Button variant="primary" size="md" iconName="wallet" onPress={onDepositPress} fullWidth={narrow}>
            Add funds
          </Button>
        </View>
        {stockAccounts && stockAccounts.length > 0 && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {stockAccounts.map((acc) => (
              <View
                key={acc.accountTypeId}
                style={{
                  backgroundColor: palette.surfaceElevated,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderWidth: 1,
                  borderColor: acc.isUtility ? palette.accent : palette.surfaceBorderStrong
                }}
              >
                <Text style={{ fontSize: 14, color: palette.textSecondary, fontWeight: '600' }}>{acc.name}</Text>
                <Text style={[{ fontSize: 14, fontWeight: '800', color: palette.textPrimary }, tabularNums]}>
                  {acc.currency === 'USD' ? formatUsd(acc.balance) : formatZig(acc.balance)}
                </Text>
              </View>
            ))}
          </View>
        )}
        <View style={dashboardStyles.balanceMetaRow}>
          <Text style={dashboardStyles.balanceMeta} numberOfLines={1}>Account: {holder}</Text>
        </View>
      </Card.Content>
    </Card>
  );
}
