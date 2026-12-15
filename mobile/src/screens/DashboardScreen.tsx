import { useHotTheme } from '../context/ThemeContext';
import { ConnectivityBanner } from '../components/ConnectivityBanner';
import { CopilotDrawer } from '../components/CopilotDrawer';
import { RoleHighlights } from '../components/dashboard/RoleHighlights';
import { Button } from '../components/ui';
import React from 'react';
import { View, RefreshControl } from 'react-native';
import { Container, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useDashboardViewModel } from '../viewmodels/useDashboardViewModel';
import ExecutiveSpeedBar from '../components/ExecutiveSpeedBar';

import { DashboardHeader } from '../components/dashboard/DashboardHeader';
import { WalletBalanceBanner } from '../components/dashboard/WalletBalanceBanner';
import { ServiceGrid } from '../components/dashboard/ServiceGrid';
import { EnterpriseSystemsGrid } from '../components/dashboard/EnterpriseSystemsGrid';
import { RecentPurchasesCard } from '../components/dashboard/RecentPurchasesCard';

export default function DashboardScreen({ navigation }: any) {
  const { colors: palette } = useHotTheme();
  const [copilot, setCopilot] = React.useState(false);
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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.hotGold} />}
    >
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <DashboardHeader
          user={user}
          currency={currency}
          onToggleCurrency={toggleCurrency}
        />

        <RoleHighlights role={user?.accountType} navigate={(screen) => navigation.navigate(screen)} />
        <ConnectivityBanner onOpenVault={() => navigation.navigate('Vault')} />
        <Button variant="secondary" onPress={() => setCopilot(true)}>HOT Copilot</Button>
        <CopilotDrawer visible={copilot} onClose={() => setCopilot(false)} onNavigate={(screen) => navigation.navigate(screen)} />

        <ExecutiveSpeedBar navigation={navigation} />

        <WalletBalanceBanner
          user={user}
          currency={currency}
          balanceUsd={balanceUsd}
          balanceZig={balanceZig}
          stockAccounts={stockAccounts}
          onDepositPress={() => navigation.navigate('Wallet')}
        />

        <ServiceGrid onNavigate={(screen, params) => navigation.navigate(screen, params)} />

        <EnterpriseSystemsGrid onNavigate={(screen) => navigation.navigate(screen)} />

        <RecentPurchasesCard
          vaultItems={vaultItems}
          onViewAll={() => navigation.navigate('Vault')}
        />

        <View style={{ height: 24 }} />
      </Container>
    </KeyboardSafeScroll>
  );
}
