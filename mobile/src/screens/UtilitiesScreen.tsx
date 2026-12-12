import { useHotTheme } from '../context/ThemeContext';
import { PreDebitConfirmModal } from '../components/PreDebitConfirmModal';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Container, Card, Input, Button, Tabs, Badge, PageHeader, KeyboardSafeScroll } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useUtilitiesViewModel } from '../viewmodels/useUtilitiesViewModel';

export default function UtilitiesScreen({ route }: any) {
  const { colors: palette } = useHotTheme();
  const vm = useUtilitiesViewModel(route?.params?.provider);

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          title="TelOne & Nyaradzo Bill Payments"
          subtitle="Direct HOT Recharge V3 integration for TelOne fixed-line/broadband/LTE packages and Nyaradzo Funeral Services policy payments."
          badges={[
            { label: 'TELONE FIXED & FIBER', variant: 'info' },
            { label: 'NYARADZO POLICIES', variant: 'success' }
          ]}
        />

        <View style={{ marginBottom: Tokens.spacing.lg }}>
          <Tabs
            tabs={[
              { id: 'TELONE', label: 'TelOne (USD & ZiG)' },
              { id: 'NYARADZO', label: 'Nyaradzo Funeral Policy' }
            ]}
            activeTab={vm.provider}
            onTabChange={(k) => vm.switchProvider(k as any)}
          />
        </View>

        <Card style={{ marginBottom: Tokens.spacing.md }}>
          <Card.Header>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.textPrimary, fontSize: 16, fontWeight: '800' }}>
                {vm.provider === 'TELONE' ? 'TelOne Account / Landline' : 'Nyaradzo Policy Number'}
              </Text>
              {vm.provider === 'TELONE' ? (
                <TouchableOpacity
                  onPress={vm.toggleCurrency}
                  style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#1E2430' }}
                >
                  <Text style={{ color: palette.hotGold, fontSize: 11, fontWeight: '800' }}>
                    {vm.currency} Mode (Tap to Switch)
                  </Text>
                </TouchableOpacity>
              ) : (
                <Badge label="Account #2 • ZiG Utility" variant="success" size="sm" />
              )}
            </View>
          </Card.Header>
          <Card.Content>
            <Input
              label={vm.provider === 'TELONE' ? 'Landline or Account Number' : 'Nyaradzo Policy Reference'}
              placeholder={vm.provider === 'TELONE' ? 'e.g. 0242700123' : 'e.g. NYR-884920'}
              value={vm.accountNumber}
              error={vm.debit.problems.target}
              onChangeText={vm.setAccountNumber}
              required
              helperText="Use the account or policy number shown on your provider statement."
            />
            <Button variant="ghost" onPress={() => vm.setAccountNumber(vm.provider === 'TELONE' ? '0242700123' : 'NYR-884920')}>Use sample account</Button>

            <View style={{ marginTop: Tokens.spacing.sm }}>
              <Button variant="outline" size="sm" loading={vm.verifying} onPress={vm.verifyAccount}>
                🔍 Verify {vm.provider === 'TELONE' ? 'TelOne Account' : 'Policy Holder'} (V3 Query)
              </Button>
            </View>

            {vm.customerInfo && (
              <View
                style={{
                  marginTop: Tokens.spacing.md,
                  padding: Tokens.spacing.md,
                  borderRadius: Tokens.radii.md,
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  borderWidth: 1,
                  borderColor: 'rgba(16, 185, 129, 0.3)'
                }}
              >
                <Text style={{ color: palette.zesaGreen, fontWeight: '800', fontSize: 13 }}>
                  ✓ {vm.customerInfo.customerName}
                </Text>
                <Text style={{ color: palette.textSecondary, fontSize: 12, marginTop: 2 }}>
                  {vm.customerInfo.address || 'Verified via HOT Recharge V3 API'}
                  {vm.customerInfo.balance !== undefined
                    ? ` • Current Balance: ${vm.customerInfo.currency || vm.currency} ${vm.customerInfo.balance.toFixed(2)}`
                    : ''}
                </Text>
              </View>
            )}
          </Card.Content>
        </Card>

        {vm.provider === 'TELONE' && vm.telonePackages.length > 0 && (
          <Card style={{ marginBottom: Tokens.spacing.md }}>
            <Card.Header>
              <Text style={{ color: palette.textPrimary, fontSize: 15, fontWeight: '800' }}>
                Dynamic TelOne Packages (/query/stock/{vm.currency === 'USD' ? '40' : '31'})
              </Text>
            </Card.Header>
            <Card.Content>
              {vm.telonePackages.map((pkg: any) => {
                const active = String(pkg.productCode) === String(vm.selectedCode);
                return (
                  <TouchableOpacity
                    key={pkg.productCode}
                    onPress={() => {
                      vm.setSelectedCode(String(pkg.productCode));
                      vm.setAmount(String(pkg.amount));
                    }}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      marginBottom: 8,
                      backgroundColor: active ? 'rgba(229, 25, 55, 0.14)' : '#0D1016',
                      borderWidth: 1,
                      borderColor: active ? palette.hotRed : 'rgba(255,255,255,0.08)',
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 13 }}>
                        {pkg.name}
                      </Text>
                      <Text style={{ color: palette.textMuted, fontSize: 11 }}>{pkg.description}</Text>
                    </View>
                    <Text style={{ color: palette.hotGold, fontWeight: '900', fontSize: 14 }}>
                      {pkg.currency === 'USD' ? `$${pkg.amount}` : `${pkg.amount} ZiG`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </Card.Content>
          </Card>
        )}

        <Card style={{ marginBottom: Tokens.spacing.lg }}>
          <Card.Header>
            <Text style={{ color: palette.textPrimary, fontSize: 15, fontWeight: '800' }}>
              Payment & Notification Options
            </Text>
          </Card.Header>
          <Card.Content>
            <Input
              label={`Amount (${vm.currency})`}
              keyboardType="numeric"
              value={vm.amount}
              error={vm.debit.problems.amount}
              onChangeText={vm.setAmount}
            />
            <View style={{ height: 10 }} />
            <Input
              label="SMS Receipt Phone Number"
              helperText="The customer receives their payment receipt at this number."
              keyboardType="phone-pad"
              value={vm.notifyNumber}
              onChangeText={vm.setNotifyNumber}
              placeholder="0784529134"
            />
          </Card.Content>
        </Card>

        <Button
          variant="primary"
          size="lg"
          loading={vm.loading}
          disabled={vm.loading}
          onPress={vm.submitPayment}
        >
          Pay {vm.provider === 'NYARADZO' ? `Nyaradzo Policy (${vm.amount} ZiG)` : `TelOne (${vm.currency === 'USD' ? '$' : ''}${vm.amount} ${vm.currency})`}
        </Button>

        <View style={{ height: 24 }} />
        <PreDebitConfirmModal review={vm.debit.review} onCancel={vm.debit.cancel} onConfirm={vm.debit.confirm} />
      </Container>
    </KeyboardSafeScroll>
  );
}
