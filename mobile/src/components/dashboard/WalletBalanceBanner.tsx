import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text } from 'react-native';
import { Card, Button } from '../ui';
import { UserProfile, CurrencyType, StockAccountBalance } from '../../types';
import { Tokens } from '../../theme/tokens';
import { useDashboardStyles } from './dashboard.styles';

export interface WalletBalanceBannerProps {
  user: UserProfile | null;
  currency: CurrencyType;
  balanceUsd: number;
  balanceZig: number;
  stockAccounts?: StockAccountBalance[];
  onDepositPress: () => void;
}

export function WalletBalanceBanner({
  user,
  currency,
  balanceUsd,
  balanceZig,
  stockAccounts,
  onDepositPress
}: WalletBalanceBannerProps) {
  const { colors: palette } = useHotTheme();
  const dashboardStyles = useDashboardStyles();
  return (
    <Card style={dashboardStyles.balanceCard}>
      <Card.Content>
        <View style={dashboardStyles.balanceRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={dashboardStyles.balanceLabel}>4-Wallet Regulatory StockAccounts</Text>
            <Text style={dashboardStyles.balanceAmount}>
              {currency === 'USD' ? `$${balanceUsd.toFixed(2)}` : `${balanceZig.toFixed(2)}`}{' '}
              <Text style={dashboardStyles.currencyCode}>{currency}</Text>
            </Text>
          </View>
          <Button variant="primary" size="sm" onPress={onDepositPress}>
            Stock Wallets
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
                  borderColor: acc.isUtility ? palette.primary : palette.surfaceBorderStrong
                }}
              >
                <Text style={{ fontSize: 10, color: palette.textSecondary, fontWeight: '600' }}>
                  {acc.name}
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '800', color: acc.currency === 'USD' ? palette.hotGold : palette.zesaGreen }}>
                  {acc.currency === 'USD' ? `$${acc.balance.toFixed(2)}` : `${acc.balance.toFixed(0)} ZiG`}
                </Text>
              </View>
            ))}
          </View>
        )}
        <View style={dashboardStyles.balanceMetaRow}>
          <Text style={dashboardStyles.balanceMeta}>Account: {user?.name || user?.fullName || 'Brian Lupao'}</Text>
          <Text style={dashboardStyles.balanceNetwork}>IMTT & 0% VAT Segregated</Text>
        </View>
      </Card.Content>
    </Card>
  );
}
