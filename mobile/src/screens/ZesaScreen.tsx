import { PreDebitConfirmModal } from '../components/PreDebitConfirmModal';
import React from 'react';
import { Container, Button, PageHeader, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import CameraMeterScannerModal from '../components/CameraMeterScannerModal';
import PaymentStateMachineModal from '../components/PaymentStateMachineModal';
import { useZesaViewModel } from '../viewmodels/useZesaViewModel';

import { MeterVerificationCard } from '../components/zesa/MeterVerificationCard';
import { TariffOptimizerCard } from '../components/zesa/TariffOptimizerCard';
import { PaymentRailSelector } from '../components/zesa/PaymentRailSelector';
import { TokenSuccessModal } from '../components/zesa/TokenSuccessModal';

export default function ZesaScreen({ route }: any) {
  const vm = useZesaViewModel(route?.params?.meter);

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          title="Buy ZESA Prepaid Electricity"
          subtitle="Official real-time token dispensation from ZETDC national grid infrastructure via HOT Recharge V3 API (0% VAT Utility StockAccounts #4 USD & #2 ZiG)."
          badges={[
            { label: 'ZETDC PREPAID GATEWAY', variant: 'warning' },
            { label: 'HOT V3 MVVM PROTOCOL', variant: 'success' }
          ]}
        />

        <MeterVerificationCard
          meterNumber={vm.meterNumber}
          error={vm.debit.problems.target}
          onMeterChange={vm.setMeterNumber}
          validating={vm.validating}
          customerInfo={vm.customerInfo}
          verificationUnavailable={vm.verificationUnavailable}
          isSandbox={vm.isSandbox}
          onScanPress={() => vm.setScannerVisible(true)}
        />

        <TariffOptimizerCard
          amount={vm.amount}
          error={vm.debit.problems.amount}
          onAmountChange={vm.setAmount}
          currency={vm.currency}
          onToggleCurrency={vm.toggleCurrency}
          estKwh={vm.estKwh}
        />

        <PaymentRailSelector
          {...vm.capabilities}
          selectedRail={vm.paymentMethod}
          onSelectRail={vm.setPaymentMethod}
        />

        <Button
          variant="primary"
          size="lg"
          disabled={!vm.capabilities.methods.includes(vm.paymentMethod) || !vm.meterNumber.trim() || !vm.amount.trim() || vm.validating}
          onPress={vm.handleStartPurchase}
        >
          Review {vm.currency === 'USD' ? `$${vm.amount || '0.00'}` : `${vm.amount || '0'} ZiG`} ZETDC Purchase
        </Button>

        <CameraMeterScannerModal
          visible={vm.scannerVisible}
          onDismiss={() => vm.setScannerVisible(false)}
          onMeterScanned={(scanned) => {
            vm.setMeterNumber(scanned);
            void vm.verifyMeter(scanned);
          }}
        />

        <PaymentStateMachineModal {...vm.payment} onDismiss={vm.payment.dismiss} />

        <TokenSuccessModal
          visible={vm.modalVisible}
          onClose={() => vm.setModalVisible(false)}
          tokenResult={vm.tokenResult}
          meterNumber={vm.meterNumber}
          onCopyToken={vm.copyToken}
          onShareToken={vm.shareToken}
        />
        <PreDebitConfirmModal review={vm.debit.review} onCancel={vm.debit.cancel} onConfirm={vm.debit.confirm} />
      </Container>
    </KeyboardSafeScroll>
  );
}
