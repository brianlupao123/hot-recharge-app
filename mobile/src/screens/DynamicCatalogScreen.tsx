import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import { PreDebitConfirmModal } from '../components/PreDebitConfirmModal';
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import {
  Container,
  Card,
  Input,
  Button,
  Badge,
  PageHeader,
  KeyboardSafeScroll
} from '../components/ui';
import { Icon } from '../components/ui/Icon';
import { Tokens } from '../theme/tokens';
import { useDynamicCatalogViewModel } from '../viewmodels/useDynamicCatalogViewModel';

const WALLET_FILTERS = [
  { id: 0, label: 'All Wallets' },
  { id: 3, label: '#3 USD' },
  { id: 4, label: '#4 USD Utility' },
  { id: 1, label: '#1 ZiG' },
  { id: 2, label: '#2 ZiG Utility' }
];

export default function DynamicCatalogScreen() {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const vm = useDynamicCatalogViewModel();

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader
          eyebrow="Products"
          icon="grid"
          title="All products"
          subtitle="Browse every product you can buy. The options and prices come live from the provider."
          badges={[
            { label: `${vm.products.length} products available`, variant: 'brand' }
          ]}
        />

        {/* Search & StockAccount Filter */}
        <Card style={{ marginBottom: Tokens.spacing.md }}>
          <Card.Content>
            <Input
              label="Search products (by name, network or service)"
              placeholder="e.g. 100, 200, ZETDC, TelOne, Nyaradzo, SmartBiz..."
              value={vm.search}
              onChangeText={vm.setSearch}
            />
            <View style={styles.filterRow}>
              {WALLET_FILTERS.map((wf) => {
                const active = vm.walletFilter === wf.id;
                return (
                  <TouchableOpacity
                    key={wf.id}
                    onPress={() => vm.setWalletFilter(wf.id)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                      {wf.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card.Content>
        </Card>

        {/* Horizontal / Compact Grid of Discovered V3 Products */}
        <Card style={{ marginBottom: Tokens.spacing.md }}>
          <Card.Header>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>
                Choose a product ({vm.filteredProducts.length})
              </Text>
              <TouchableOpacity onPress={vm.loadCatalog} accessibilityRole="button" accessibilityLabel="Refresh product list" style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Icon name="refresh" size={18} color={palette.accent} />
                <Text style={{ color: palette.accent, fontSize: 14, fontWeight: '700' }}>
                  Refresh list
                </Text>
              </TouchableOpacity>
            </View>
          </Card.Header>
          <Card.Content>
            <View style={styles.productGrid}>
              {vm.filteredProducts.map((prod) => {
                const active = vm.selectedProduct?.productId === prod.productId;
                return (
                  <TouchableOpacity
                    key={prod.productId}
                    onPress={() => vm.selectProduct(prod)}
                    style={[styles.productPill, active && styles.productPillActive]}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={styles.productIdBadge}>ID #{prod.productId}</Text>
                      <Text style={styles.walletBadge}>Acct #{prod.accountTypeId}</Text>
                    </View>
                    <Text style={styles.productName} numberOfLines={2}>
                      {prod.name}
                    </Text>
                    <Text style={styles.productMeta}>
                      {prod.currency} • {(prod.requiredOptions || []).length} req opts
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Card.Content>
        </Card>

        {/* Dynamic Schema-Driven Form for Selected Product */}
        {vm.selectedProduct && (
          <Card style={{ marginBottom: Tokens.spacing.lg, borderColor: palette.accent }}>
            <Card.Header>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={styles.selectedTitle}>
                    #{vm.selectedProduct.productId} • {vm.selectedProduct.name}
                  </Text>
                  <Text style={styles.selectedSub}>
                    {vm.selectedProduct.targetInfo || 'Fill in the details below'}
                  </Text>
                </View>
                <Badge
                  variant={vm.selectedProduct.accountTypeId === 2 || vm.selectedProduct.accountTypeId === 4 ? 'info' : 'warning'}
                  label={`StockAccount #${vm.selectedProduct.accountTypeId}`}
                  size="sm"
                />
              </View>
            </Card.Header>

            <Card.Content>
              <Input
                label={vm.selectedProduct.targetType || 'Target Account / Mobile / Meter'}
                value={vm.target}
              error={vm.debit.problems.target}
                onChangeText={vm.setTarget}
                placeholder="Enter target account or subscriber number"
                helperText={vm.selectedProduct.targetInfo}
                required
              />

              {(vm.selectedProduct.supportsCustomerQuery ||
                [15, 24, 30, 31, 32, 33, 40, 41, 42].includes(vm.selectedProduct.productId)) && (
                <View style={{ marginBottom: Tokens.spacing.sm }}>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={vm.verifyingCustomer}
                    iconName="search"
                    onPress={vm.verifyCustomer}
                  >
                    Check customer details
                  </Button>
                  {vm.customerInfo && (
                    <View style={styles.verifiedBox}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Icon name="checkCircle" size={20} color={palette.successText} />
                        <Text style={[styles.verifiedTitle, { flexShrink: 1 }]}>{vm.customerInfo.customerName}</Text>
                      </View>
                      <Text style={styles.verifiedSub}>{vm.customerInfo.address || 'Details confirmed'}</Text>
                    </View>
                  )}
                </View>
              )}

              {/* Dynamic Stock / Bundles Picker from /query/stock/{ProductId} */}
              {vm.stockPackages.length > 0 && (
                <View style={{ marginBottom: Tokens.spacing.md }}>
                  <Text style={styles.dynamicHeading}>
                    Available packages
                  </Text>
                  {vm.stockPackages.slice(0, 8).map((pkg: any) => {
                    const active = String(vm.optionValues.ProductCode) === String(pkg.productCode);
                    return (
                      <TouchableOpacity
                        key={pkg.productCode}
                        onPress={() => {
                          vm.setOptionValue('ProductCode', String(pkg.productCode));
                          if (pkg.amount) vm.setAmount(String(pkg.amount));
                        }}
                        style={[styles.pkgRow, active && styles.pkgRowActive]}
                      >
                        <View style={{ flex: 1, paddingRight: 8 }}>
                          <Text style={{ color: palette.textPrimary, fontSize: 14, fontWeight: '700' }}>
                            {pkg.name} ({pkg.productCode})
                          </Text>
                          {pkg.description ? (
                            <Text style={{ color: palette.textMuted, fontSize: 14 }}>
                              {pkg.description}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={{ color: palette.hotGold, fontWeight: '900', fontSize: 14 }}>
                          {pkg.currency === 'USD' ? `$${pkg.amount}` : `${pkg.amount} ZiG`}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* Dynamically Generated requiredOptions Inputs */}
              {(vm.selectedProduct.requiredOptions || []).map((opt) => (
                <Input
                  key={opt.name}
                  label={opt.name.toLowerCase() === 'notifynumber' ? 'SMS Receipt Phone Number' : opt.name}
                  required
                  placeholder={opt.description || `Enter ${opt.name}`}
                  value={vm.optionValues[opt.name] || ''}
                  onChangeText={(v) => vm.setOptionValue(opt.name, v)}
                />
              ))}

              <Input
                label={`Amount (${vm.selectedProduct.currency}) • Min ${vm.selectedProduct.minimumRecharge ?? 0.1} / Max ${vm.selectedProduct.maxRecharge ?? 10000}`}
                value={vm.amount}
              error={vm.debit.problems.amount}
                onChangeText={vm.setAmount}
                keyboardType="decimal-pad"
              />

              <Button
                variant="primary"
                size="lg"
                loading={vm.submitting}
                disabled={vm.submitting}
                onPress={vm.executeDynamicRecharge}
                fullWidth
              >
                Buy now
              </Button>

              {vm.lastResult && (
                <View style={styles.resultBox}>
                  <Text style={styles.resultTitle}>
                    {vm.lastResult.message || 'Transaction completed'}
                  </Text>
                  {vm.lastResult.token && (
                    <Text style={styles.resultCode}>TOKEN: {vm.lastResult.token}</Text>
                  )}
                  {vm.lastResult.pin && (
                    <Text style={styles.resultCode}>PIN: {vm.lastResult.pin}</Text>
                  )}
                  <Text style={styles.resultSub}>
                    Ref: {vm.lastResult.reference} • Saved to Offline Vault
                  </Text>
                </View>
              )}
            </Card.Content>
          </Card>
        )}
        <PreDebitConfirmModal review={vm.debit.review} onCancel={vm.debit.cancel} onConfirm={vm.debit.confirm} />
      </Container>
    </KeyboardSafeScroll>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong
  },
  filterChipActive: {
    backgroundColor: palette.accentSubtle,
    borderColor: palette.accent,
    borderWidth: 2
  },
  filterChipText: {
    color: palette.textSecondary,
    fontSize: 14,
    fontWeight: '600'
  },
  filterChipTextActive: {
    color: palette.accent,
    fontWeight: '800'
  },
  sectionTitle: {
    color: palette.textPrimary,
    fontSize: 15,
    fontWeight: '800'
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  productPill: {
    width: '48%',
    minWidth: 145,
    flexGrow: 1,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: palette.surfaceBorder
  },
  productPillActive: {
    backgroundColor: palette.accentSubtle,
    borderColor: palette.accent,
    borderWidth: 2
  },
  productIdBadge: {
    color: palette.hotGold,
    fontSize: 14,
    fontWeight: '900'
  },
  walletBadge: {
    color: palette.textMuted,
    fontSize: 14,
    fontWeight: '700'
  },
  productName: {
    color: palette.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4
  },
  productMeta: {
    color: palette.textSecondary,
    fontSize: 14,
    marginTop: 3
  },
  selectedTitle: {
    color: palette.textPrimary,
    fontSize: 16,
    fontWeight: '900'
  },
  selectedSub: {
    color: palette.textSecondary,
    fontSize: 14,
    marginTop: 2
  },
  dynamicHeading: {
    color: palette.hotGold,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 8
  },
  pkgRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 10,
    borderRadius: 8,
    marginBottom: 6,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.surfaceBorder
  },
  pkgRowActive: {
    backgroundColor: palette.secondarySubtle,
    borderColor: palette.hotGold
  },
  verifiedBox: {
    marginTop: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: palette.zesaGreenSubtle,
    borderWidth: 1,
    borderColor: palette.zesaGreen
  },
  verifiedTitle: {
    color: palette.zesaGreen,
    fontSize: 14,
    fontWeight: '800'
  },
  verifiedSub: {
    color: palette.textSecondary,
    fontSize: 14,
    marginTop: 2
  },
  resultBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: palette.zesaGreenSubtle,
    borderWidth: 1,
    borderColor: palette.zesaGreen
  },
  resultTitle: {
    color: palette.zesaGreen,
    fontWeight: '800',
    fontSize: 14
  },
  resultCode: {
    color: palette.textPrimary,
    fontFamily: 'monospace',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 6
  },
  resultSub: {
    color: palette.textSecondary,
    fontSize: 14,
    marginTop: 4
  }
});
