import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Container, Card, Button, Tabs, Badge, PageHeader, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useAirtimeViewModel } from '../viewmodels/useAirtimeViewModel';

import { CarrierInputCard } from '../components/airtime/CarrierInputCard';
import { AirtimeAmountCard } from '../components/airtime/AirtimeAmountCard';
import { BundlePackageList } from '../components/airtime/BundlePackageList';

export default function AirtimeScreen({ route }: any) {
  const vm = useAirtimeViewModel(route?.params?.phone, route?.params?.tab);

  const header = (
    <View style={{ paddingTop: Tokens.spacing.lg }}>
        <PageHeader
          title="Airtime, Bundles & PIN Vouchers"
          subtitle="MVVM-powered HOT Recharge V3 integration featuring recommended Product #100 USD Pinless, MNO auto-detection, dynamic bundles, and 16-digit PINs."
          badges={[
            { label: 'PRODUCT #100 PINLESS READY', variant: 'brand' },
            { label: 'ECONET • NETONE • TELECEL', variant: 'success' }
          ]}
        />

        <View style={{ marginBottom: Tokens.spacing.lg }}>
          <Tabs
            tabs={[
              { id: 'universal_100', label: 'Product #100' },
              { id: 'airtime', label: 'By Carrier' },
              { id: 'bundles', label: 'Data Bundles' },
              { id: 'pins', label: 'PIN Vouchers' }
            ]}
            activeTab={vm.mode}
            onTabChange={(k) => vm.setMode(k as any)}
          />
        </View>

        <CarrierInputCard
          phoneNumber={vm.phoneNumber}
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
                <Text style={{ color: Tokens.colors.textPrimary, fontSize: 15, fontWeight: '800' }}>
                  Select PIN Denomination (/query/stock/35)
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
                      backgroundColor: active ? 'rgba(245, 166, 35, 0.14)' : '#0D1016',
                      borderWidth: 1,
                      borderColor: active ? Tokens.colors.hotGold : 'rgba(255,255,255,0.08)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <View>
                      <Text style={{ color: Tokens.colors.textPrimary, fontWeight: '700', fontSize: 13 }}>{item.name}</Text>
                      <Text style={{ color: Tokens.colors.textMuted, fontSize: 11 }}>{item.description}</Text>
                    </View>
                    <Text style={{ color: Tokens.colors.hotGold, fontWeight: '900', fontSize: 14 }}>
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
            onAmountChange={vm.setAmount}
            currency={vm.currency}
            onToggleCurrency={vm.toggleCurrency}
          />
        );

  const footer = (
    <>
        <Button
          variant="primary"
          size="lg"
          loading={vm.loading}
          disabled={vm.loading || !vm.phoneNumber}
          onPress={vm.executePurchase}
        >
          {vm.mode === 'bundles'
            ? `Send Bundle to ${vm.phoneNumber}`
            : vm.mode === 'pins'
            ? `Generate PIN Voucher (${vm.selectedPinCode})`
            : `Recharge ${vm.phoneNumber} via Product #${vm.carrier.productId}`}
        </Button>

        {vm.lastReceipt?.pin && (
          <Card style={{ marginTop: Tokens.spacing.md, borderColor: Tokens.colors.hotGold }}>
            <Card.Content>
              <Text style={{ color: Tokens.colors.hotGold, fontWeight: '800', fontSize: 12 }}>LAST DISPENSED PIN VOUCHER</Text>
              <Text style={{ color: '#FFF', fontFamily: 'monospace', fontSize: 20, fontWeight: '900', marginTop: 6 }}>
                {vm.lastReceipt.pin}
              </Text>
              <Text style={{ color: Tokens.colors.textSecondary, fontSize: 11, marginTop: 4 }}>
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
