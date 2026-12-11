import React from 'react';
import {
  View,
  RefreshControl
} from 'react-native';
import { Container, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useDashboardViewModel } from '../viewmodels/useDashboardViewModel';
import ExecutiveSpeedBar from '../components/ExecutiveSpeedBar';
import PaymentStateMachineModal from '../components/PaymentStateMachineModal';

import { DashboardHeader } from '../components/dashboard/DashboardHeader';
import { WalletBalanceBanner } from '../components/dashboard/WalletBalanceBanner';
import { ServiceGrid } from '../components/dashboard/ServiceGrid';
import { EnterpriseSystemsGrid } from '../components/dashboard/EnterpriseSystemsGrid';
import { RecentPurchasesCard } from '../components/dashboard/RecentPurchasesCard';

export default function DashboardScreen({ navigation }: any) {
  const {
    user,
    currency,
    toggleCurrency,
    balanceUsd,
    balanceZig,
    stockAccounts,
    vaultItems,
    refreshing,
    onRefresh,
    payment, runQuickZesaRecharge, runQuickAirtimeRecharge
  } = useDashboardViewModel();
  return (
    <KeyboardSafeScroll
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Tokens.colors.hotGold} />}
    >
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        {/* Brand Header */}
        <DashboardHeader
          user={user}
          currency={currency}
          onToggleCurrency={toggleCurrency}
        />

        {/* Instant Services & Actions SpeedBar */}
        <ExecutiveSpeedBar
          navigation={navigation}
          onQuickZesaRecharge={runQuickZesaRecharge}
          onQuickAirtimeRecharge={runQuickAirtimeRecharge}
        />

        {/* In-App Wallet Balance Banner */}
        <WalletBalanceBanner
          user={user}
          currency={currency}
          balanceUsd={balanceUsd}
          balanceZig={balanceZig}
          stockAccounts={stockAccounts}
          onDepositPress={() => navigation.navigate('Wallet')}
        />

        {/* 4 Core Recharge Services Tiles */}
        <ServiceGrid onNavigate={(screen, params) => navigation.navigate(screen, params)} />

        {/* Enterprise Subsystems Grid */}
        <EnterpriseSystemsGrid onNavigate={(screen) => navigation.navigate(screen)} />

        {/* Recent Purchases Vault List */}
        <RecentPurchasesCard
          vaultItems={vaultItems}
          onViewAll={() => navigation.navigate('Vault')}
        />

        {/* 5-Stage Payment Pipeline Modal */}
        <PaymentStateMachineModal {...payment} onDismiss={payment.dismiss} />

        <View style={{ height: 24 }} />
      </Container>
    </KeyboardSafeScroll>
  );
}
