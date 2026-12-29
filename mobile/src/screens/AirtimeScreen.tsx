import { useHotTheme } from '../context/ThemeContext';
import { PreDebitConfirmModal } from '../components/PreDebitConfirmModal';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Container, Card, Button, Tabs, Badge, PageHeader, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { SCREEN_COPY } from '../copy/plainWords';
import { useAirtimeViewModel } from '../viewmodels/useAirtimeViewModel';

import { CarrierInputCard } from '../components/airtime/CarrierInputCard';
import { AirtimeAmountCard } from '../components/airtime/AirtimeAmountCard';
import { BundlePackageList } from '../components/airtime/BundlePackageList';

export default function AirtimeScreen({ route }: any) {
  const { colors: palette } = useHotTheme();
  const vm = useAirtimeViewModel(route?.params?.phone, route?.params?.tab);

  const header = (
    <View style={{ paddingTop: Tokens.spacing.lg }}>
        <PageHeader
          eyebrow="Airtime"
          icon="phone"
          title={SCREEN_COPY.airtime.title}
          subtitle={SCREEN_COPY.airtime.subtitle}
        />

        <View style={{ marginBottom: Tokens.spacing.lg }}>
          <Tabs
            tabs={[
              { id: 'universal_100', label: 'Any network' },
              { id: 'airtime', label: 'By network' },
              { id: 'bundles', label: 'Data bundles' },
              { id: 'pins', label: 'PIN vouchers' }
            ]}
            activeTab={vm.mode}
            onTabChange={(k) => vm.setMode(k as any)}
          />
        </View>

        <CarrierInputCard
          phoneNumber={vm.phoneNumber}
          error={vm.debit.problems.target}
          onPhoneChange={vm.setPhoneNumber}
          carrier={vm.carrier}
          currency={vm.currency}
        />

    </View>
  );

  const controls = vm.mode === 'pins' ? (
          <Card style={{ marginBottom: Tokens.spacing.md }}>
            <Card.Header>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: palette.textPrimary, fontSize: 15, fontWeight: '800' }}>
                  Choose a PIN voucher value
                </Text>
                <Badge label="DISPENSES 16-DIGIT PIN" variant="warning" size="sm" />
              </View>
            </Card.Header>
            <Card.Content>
              {vm.pinStock.map((item: any) => {
                const active = item.productCode === vm.selectedPinCode;
                return (
                  <TouchableOpacity
                    key={item.productCode}
                    onPress={() => vm.setSelectedPinCode(item.productCode)}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      marginBottom: 8,
                      backgroundColor: active ? palette.accentSubtle : palette.surfaceElevated,
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? palette.accent : palette.surfaceBorder,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <View>
                      <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 14 }}>{item.name}</Text>
                      <Text style={{ color: palette.textMuted, fontSize: 14 }}>{item.description}</Text>
                    </View>
                    <Text style={{ color: palette.hotGold, fontWeight: '900', fontSize: 14 }}>
                      ${Number(item.amount).toFixed(2)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </Card.Content>
          </Card>
        ) : (
          <AirtimeAmountCard
            amount={vm.amount}
            error={vm.debit.problems.amount}
          onAmountChange={vm.setAmount}
            currency={vm.currency}
            onToggleCurrency={vm.toggleCurrency}
          />
        );

  const footer = (
    <>
        <PreDebitConfirmModal review={vm.debit.review} onCancel={vm.debit.cancel} onConfirm={vm.debit.confirm} />
        <Button
          variant="primary"
          size="lg"
          loading={vm.loading}
          disabled={vm.loading || !vm.phoneNumber}
          onPress={vm.executePurchase}
        >
          {vm.mode === 'bundles'
            ? vm.phoneNumber ? `Send bundle to ${vm.phoneNumber}` : 'Send bundle'
            : vm.mode === 'pins'
            ? `Generate PIN Voucher (${vm.selectedPinCode})`
            : vm.phoneNumber ? `Buy airtime for ${vm.phoneNumber}` : 'Buy airtime'}
        </Button>

        {vm.lastReceipt?.pin && (
          <Card style={{ marginTop: Tokens.spacing.md, borderColor: palette.hotGold }}>
            <Card.Content>
              <Text style={{ color: palette.hotGold, fontWeight: '800', fontSize: 14 }}>LAST DISPENSED PIN VOUCHER</Text>
              <Text style={{ color: palette.textPrimary, fontFamily: 'monospace', fontSize: 20, fontWeight: '900', marginTop: 6 }}>
                {vm.lastReceipt.pin}
              </Text>
              <Text style={{ color: palette.textSecondary, fontSize: 14, marginTop: 4 }}>
                Serial: {vm.lastReceipt.pinSerial} • Saved to Vault
              </Text>
            </Card.Content>
          </Card>
        )}

        <View style={{ height: 24 }} />
    </>
  );

  if (vm.mode === 'bundles') return <BundlePackageList bundles={vm.bundles} selectedBundle={vm.selectedBundle}
    onSelectBundle={vm.setSelectedBundle} header={header} footer={footer} />;

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920}>
        {header}
        {controls}
        {footer}
      </Container>
    </KeyboardSafeScroll>
  );
}
