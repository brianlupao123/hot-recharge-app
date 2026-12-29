import { useHotTheme } from '../context/ThemeContext';
import { PreDebitConfirmModal } from '../components/PreDebitConfirmModal';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Container, Card, Input, Button, Tabs, Badge, PageHeader, KeyboardSafeScroll, Icon } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useUtilitiesViewModel } from '../viewmodels/useUtilitiesViewModel';

export default function UtilitiesScreen({ route }: any) {
  const { colors: palette } = useHotTheme();
  const vm = useUtilitiesViewModel(route?.params?.provider);

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          eyebrow="Bills"
          icon="wifi"
          title="TelOne & Nyaradzo Bill Payments"
          subtitle="Pay for TelOne landline, broadband and LTE, or a Nyaradzo funeral policy."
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
                <Text style={{ color: palette.hotGold, fontSize: 14, fontWeight: '800' }}>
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
              <Button variant="outline" size="sm" iconName="search" loading={vm.verifying} onPress={vm.verifyAccount}>
                Check {vm.provider === 'TELONE' ? 'TelOne account' : 'policy holder'}
              </Button>
            </View>

            {vm.customerInfo && vm.customerInfo.isValid && (
              <View
                style={{
                  marginTop: Tokens.spacing.md,
                  padding: Tokens.spacing.md,
                  borderRadius: Tokens.radii.md,
                  backgroundColor: palette.successBg,
                  borderWidth: 1,
                  borderColor: palette.successBorder
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon name="checkCircle" size={20} color={palette.successText} />
                  <Text style={{ color: palette.successText, fontWeight: '800', fontSize: 14, flexShrink: 1 }}>
                    {vm.customerInfo.customerName}
                  </Text>
                </View>
                <Text style={{ color: palette.textSecondary, fontSize: 14, marginTop: 2 }}>
                  {vm.customerInfo.address || 'Details confirmed'}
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
                  backgroundColor: palette.dangerBg,
                  borderWidth: 1,
                  borderColor: palette.dangerBorder
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon name="xCircle" size={20} color={palette.dangerText} />
                  <Text style={{ color: palette.dangerText, fontWeight: '800', fontSize: 14, flexShrink: 1 }}>
                    {vm.customerInfo.customerName || 'Account not verified'}
                  </Text>
                </View>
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
                      backgroundColor: active ? palette.accentSubtle : palette.surfaceElevated,
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? palette.accent : palette.surfaceBorder,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={{ color: palette.textPrimary, fontWeight: '700', fontSize: 14 }}>
                        {pkg.name}
                      </Text>
                      <Text style={{ color: palette.textMuted, fontSize: 14 }}>{pkg.description}</Text>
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
