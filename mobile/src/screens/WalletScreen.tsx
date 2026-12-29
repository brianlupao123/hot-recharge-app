import React from 'react';
import { Container, PageHeader, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { SCREEN_COPY } from '../copy/plainWords';
import { useWalletViewModel } from '../viewmodels/useWalletViewModel';

import { WalletBalanceGrid } from '../components/wallet/WalletBalanceGrid';
import { DepositFormCard } from '../components/wallet/DepositFormCard';

export default function WalletScreen() {
  const vm = useWalletViewModel();

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader eyebrow="Money" icon="wallet" title={SCREEN_COPY.wallet.title} subtitle={SCREEN_COPY.wallet.subtitle} />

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
      </Container>
    </KeyboardSafeScroll>
  );
}
