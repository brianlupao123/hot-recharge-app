import React from 'react';
import { Container, PageHeader, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useWalletViewModel } from '../viewmodels/useWalletViewModel';

import { WalletBalanceGrid } from '../components/wallet/WalletBalanceGrid';
import { DepositFormCard } from '../components/wallet/DepositFormCard';
import { AccountProfileCard } from '../components/wallet/AccountProfileCard';

export default function WalletScreen({ navigation }: any) {
  const vm = useWalletViewModel();

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          title="Multi-Currency Treasury Wallet"
          subtitle="Real-time balance synchronization across all 4 regulatory StockAccounts (ZiG, ZiG Utility, USD, USD Utility)."
          badges={[
            { label: '4 REGULATORY STOCKACCOUNTS', variant: 'brand' },
            { label: 'HOT V3 MVVM COMPLIANT', variant: 'success' }
          ]}
        />

        <WalletBalanceGrid
          balanceUsd={vm.balanceUsd}
          balanceZig={vm.balanceZig}
          stockAccounts={vm.stockAccounts}
        />

        <DepositFormCard
          methods={vm.deposits}
          message={vm.capabilities.message}
          refresh={vm.capabilities.refresh}
          currency={vm.currency}
          onSetCurrency={vm.setCurrency}
          depositAmount={vm.depositAmount}
          onAmountChange={vm.setDepositAmount}
          paymentRail={vm.paymentRail}
          onSelectRail={vm.setPaymentRail}
          loading={vm.loading}
          onSubmitDeposit={vm.handleDeposit}
        />

        <AccountProfileCard user={vm.user} onSignOut={vm.handleSignOut} />
      </Container>
    </KeyboardSafeScroll>
  );
}
