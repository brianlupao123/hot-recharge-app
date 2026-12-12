import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text } from 'react-native';
import { KpiCard } from '../ui';
import { StockAccountBalance } from '../../types';
import { Tokens } from '../../theme/tokens';
import { useWalletStyles } from './wallet.styles';

export interface WalletBalanceGridProps {
  balanceUsd: number;
  balanceZig: number;
  stockAccounts?: StockAccountBalance[];
}

export function WalletBalanceGrid({ balanceUsd, balanceZig, stockAccounts }: WalletBalanceGridProps) {
  const { colors: palette } = useHotTheme();
  const walletStyles = useWalletStyles();
  const accounts = stockAccounts && stockAccounts.length > 0
    ? stockAccounts
    : [
        { accountTypeId: 3, name: 'USD', balance: balanceUsd, currency: 'USD' as const, isUtility: false, taxRule: 'Standard 15% VAT / Airtime & Bundles' },
        { accountTypeId: 4, name: 'USD Utility', balance: null, currency: 'USD' as const, isUtility: true, taxRule: '0% VAT / IMTT Utility (ZETDC USD)' },
        { accountTypeId: 1, name: 'ZiG', balance: balanceZig, currency: 'ZiG' as const, isUtility: false, taxRule: 'Standard 15% VAT / Airtime & Bundles' },
        { accountTypeId: 2, name: 'ZiG Utility', balance: null, currency: 'ZiG' as const, isUtility: true, taxRule: '0% VAT / IMTT Utility (ZETDC, Nyaradzo)' }
      ];

  return (
    <View style={{ marginBottom: Tokens.spacing.md }}>
      <Text style={{ color: palette.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 8, letterSpacing: 0.6 }}>
        4 REGULATORY HOT V3 STOCK ACCOUNTS (IMTT & VAT SEGREGATED)
      </Text>
      <View style={[walletStyles.walletsRow, { flexWrap: 'wrap' }]}>
        {accounts.map((acc) => (
          <KpiCard
            key={acc.accountTypeId}
            label={`#${acc.accountTypeId} • ${acc.name}`}
            value={
              acc.balance === null ? 'Unavailable' : acc.currency === 'USD'
                ? `$${acc.balance.toFixed(2)}`
                : `${acc.balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ZiG`
            }
            valueColor={acc.balance === 0 || acc.balance === null ? palette.textMuted : undefined}
            subtitle={acc.taxRule}
            badge={{
              label: acc.isUtility ? '0% VAT UTILITY' : acc.currency,
              variant: acc.isUtility ? 'info' : acc.currency === 'USD' ? 'warning' : 'success'
            }}
            borderColor={
              acc.isUtility
                ? 'rgba(59, 130, 246, 0.45)'
                : acc.currency === 'USD'
                ? 'rgba(245, 166, 35, 0.4)'
                : 'rgba(16, 185, 129, 0.4)'
            }
          />
        ))}
      </View>
    </View>
  );
}
