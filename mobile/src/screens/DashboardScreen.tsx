import { useHotTheme } from '../context/ThemeContext';
import { ConnectivityBanner } from '../components/ConnectivityBanner';
import { RoleHighlights } from '../components/dashboard/RoleHighlights';
import React from 'react';
import { View, RefreshControl } from 'react-native';
import { Container, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useDashboardViewModel } from '../viewmodels/useDashboardViewModel';

import { DashboardHeader } from '../components/dashboard/DashboardHeader';
import { WalletBalanceBanner } from '../components/dashboard/WalletBalanceBanner';
import { ServiceGrid } from '../components/dashboard/ServiceGrid';
import { RecentPurchasesCard } from '../components/dashboard/RecentPurchasesCard';

/** Home: wallet first, then the main services, then recent items. Everything else is under More. */
export default function DashboardScreen({ navigation }: any) {
  const { colors: palette } = useHotTheme();
  const {
    user,
    currency,
    toggleCurrency,
    balanceUsd,
    balanceZig,
    stockAccounts,
    vaultItems,
    refreshing,
    onRefresh
  } = useDashboardViewModel();

  return (
    <KeyboardSafeScroll
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.accent} />}
    >
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <DashboardHeader user={user} currency={currency} onToggleCurrency={toggleCurrency} />

        <ConnectivityBanner onOpenVault={() => navigation.navigate('Vault')} />

        <WalletBalanceBanner
          user={user}
          currency={currency}
          balanceUsd={balanceUsd}
          balanceZig={balanceZig}
          stockAccounts={stockAccounts}
          onDepositPress={() => navigation.navigate('Wallet')}
        />

        <RoleHighlights role={user?.accountType} navigate={(screen) => navigation.navigate(screen)} />

        <ServiceGrid onNavigate={(screen, params) => navigation.navigate(screen, params)} />

        <RecentPurchasesCard vaultItems={vaultItems} onViewAll={() => navigation.navigate('Vault')} />

        <View style={{ height: 24 }} />
      </Container>
    </KeyboardSafeScroll>
  );
}
