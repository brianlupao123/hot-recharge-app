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
              <TouchableOpacity
                onPress={vm.toggleCurrency}
                style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: palette.surfaceElevated }}
              >
                <Text style={{ color: palette.hotGold, fontSize: 11, fontWeight: '800' }}>
                  {vm.currency} Mode (Tap to Switch)
                </Text>
              </TouchableOpacity>
            </View>
          </Card.Header>
          <Card.Content>
            <Input
              label={vm.provider === 'TELONE' ? 'Landline or Account Number' : 'Nyaradzo Policy Reference'}
              placeholder={vm.provider === 'TELONE' ? 'Enter TelOne landline or account' : 'Enter Nyaradzo policy number'}
              value={vm.accountNumber}
              error={vm.debit.problems.target}
              onChangeText={vm.setAccountNumber}
              required
              helperText="Use the account or policy number shown on your provider statement."
            />
            {vm.isSandbox && (
              <Button
                variant="ghost"
                onPress={() => vm.setAccountNumber(vm.provider === 'TELONE' ? '0242700123' : 'NYR-884920')}
              >
                Use sandbox sample account
              </Button>
            )}

            <View style={{ marginTop: Tokens.spacing.sm }}>
              <Button variant="outline" size="sm" loading={vm.verifying} onPress={vm.verifyAccount}>
                🔍 Verify {vm.provider === 'TELONE' ? 'TelOne Account' : 'Policy Holder'} (V3 Query)
              </Button>
            </View>

            {vm.customerInfo && vm.customerInfo.isValid && (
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

            {vm.customerInfo && !vm.customerInfo.isValid && (
              <View
                style={{
                  marginTop: Tokens.spacing.md,
                  padding: Tokens.spacing.md,
                  borderRadius: Tokens.radii.md,
                  backgroundColor: 'rgba(239, 68, 68, 0.1)',
                  borderWidth: 1,
                  borderColor: 'rgba(239, 68, 68, 0.4)'
                }}
              >
                <Text style={{ color: '#EF4444', fontWeight: '800', fontSize: 13 }}>
                  ✕ {vm.customerInfo.customerName || 'Account not verified'}
                </Text>
              </View>
            )}
          </Card.Content>
        </Card>

        {vm.provider === 'TELONE' && vm.telonePackages.length > 0 && (
          <Card style={{ marginBottom: Tokens.spacing.md }}>
            <Card.Header>
              <Text style={{ color: palette.textPrimary, fontSize: 15, fontWeight: '800' }}>
                Select TelOne Package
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
                      backgroundColor: active ? 'rgba(229, 25, 55, 0.14)' : palette.surfaceElevated,
                      borderWidth: 1,
                      borderColor: active ? palette.primary : 'rgba(255,255,255,0.08)',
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
                      {vm.currency} {Number(pkg.amount).toFixed(2)}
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
              Payment Amount &amp; SMS Confirmation
            </Text>
          </Card.Header>
          <Card.Content>
            <Input
              label={`Amount (${vm.currency})`}
              required
              placeholder="Enter payment amount"
              value={vm.amount}
              error={vm.debit.problems.amount}
              onChangeText={vm.setAmount}
              keyboardType="decimal-pad"
            />
            <Input
              label="SMS Receipt Phone Number"
              required
              helperText="Mobile number that receives instant payment confirmation SMS."
              placeholder="Enter customer mobile number"
              value={vm.notifyNumber}
              onChangeText={vm.setNotifyNumber}
              keyboardType="phone-pad"
            />
            <Button
              variant="primary"
              size="lg"
              loading={vm.loading}
              disabled={vm.loading || !vm.accountNumber.trim() || !vm.amount.trim() || !vm.notifyNumber.trim()}
              onPress={vm.submitPayment}
            >
              Review {vm.provider === 'NYARADZO' ? 'Nyaradzo Policy' : 'TelOne'} Payment
            </Button>
          </Card.Content>
        </Card>

        <PreDebitConfirmModal review={vm.debit.review} onCancel={vm.debit.cancel} onConfirm={vm.debit.confirm} />
      </Container>
    </KeyboardSafeScroll>
  );
}
