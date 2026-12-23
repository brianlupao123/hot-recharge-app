import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Card, Button, Badge, DataRow } from '../ui';
import type { StoredToken } from '../../domain/entities/recharge';
import { expectsElectricityToken, formatUnitsLabel } from '../../domain/services/purchaseOutcome';
import { useAnalyticsStyles } from './analytics.styles';

export interface FiscalInvoiceCardProps {
  tokens: StoredToken[];
  selectedToken: StoredToken | null;
  onSelectToken: (token: StoredToken) => void;
  onShareInvoice: (token: StoredToken) => void;
}

export function FiscalInvoiceCard({
  tokens,
  selectedToken,
  onSelectToken,
  onShareInvoice
}: FiscalInvoiceCardProps) {
  const { colors: palette } = useHotTheme();
  const analyticsStyles = useAnalyticsStyles();

  const isZeroVatUtility =
    selectedToken != null &&
    (selectedToken.type === 'ZESA' ||
      selectedToken.type === 'NYARADZO' ||
      [15, 24, 41, 42].includes(selectedToken.productId ?? 0));

  const grossCents = selectedToken ? Math.round(selectedToken.amount * 100) : 0;
  const vatCents = selectedToken
    ? typeof selectedToken.vatAmount === 'number'
      ? Math.round(selectedToken.vatAmount * 100)
      : isZeroVatUtility
      ? 0
      : Math.round((grossCents * 15) / 115)
    : 0;
  const netCents = Math.max(0, grossCents - vatCents);

  return (
    <View>
      <View style={analyticsStyles.invoiceHeaderRow}>
        <Text style={analyticsStyles.sectionTitle}>Transaction Tax Receipt &amp; Audit Record</Text>
        <Badge variant="info" label="SIGNED TRANSACTION RECEIPT" size="sm" />
      </View>

      {tokens.length > 1 && (
        <View style={analyticsStyles.tokenPillRow}>
          {tokens.slice(0, 4).map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[analyticsStyles.tokenPill, selectedToken?.id === t.id && analyticsStyles.tokenPillActive]}
              onPress={() => onSelectToken(t)}
            >
              <Text style={[analyticsStyles.tokenPillText, selectedToken?.id === t.id && analyticsStyles.tokenPillTextActive]}>
                {t.type} • {t.target}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {selectedToken ? (
        <Card style={analyticsStyles.taxInvoiceCard}>
          <Card.Content>
            <View style={analyticsStyles.invoiceHeader}>
              <View>
                <Text style={analyticsStyles.invoiceCompany}>HOT RECHARGE GATEWAY RECEIPT</Text>
                <Text style={analyticsStyles.invoiceTaxTag}>
                  {selectedToken.status === 'SUCCESS'
                    ? 'TRANSACTION RECEIPT (LOCAL CRYPTO SIGNATURE — EXTERNAL FDMS PENDING)'
                    : `STATUS: ${selectedToken.status || 'PENDING'} (NOT SETTLED)`}
                </Text>
              </View>
              <Text style={analyticsStyles.invoiceRef}>{selectedToken.receiptNumber}</Text>
            </View>

            <View style={analyticsStyles.divider} />

            <DataRow label="Target / Account:" value={selectedToken.target} isMonospace />
            <DataRow
              label="Account Holder:"
              value={selectedToken.customerName || 'Unavailable'}
            />
            {selectedToken.token && (
              <DataRow
                label="Generated Keypad Token:"
                value={selectedToken.token}
                valueColor={palette.hotGold}
                isMonospace
              />
            )}
            {expectsElectricityToken(selectedToken.productId, selectedToken.type) && (
              <DataRow label="Units Issued:" value={formatUnitsLabel(selectedToken.kwh)} />
            )}

            <View style={analyticsStyles.divider} />

            <DataRow
              label="Net Amount (Excl. VAT):"
              value={`${selectedToken.currency} ${(netCents / 100).toFixed(2)}`}
            />
            <DataRow
              label={isZeroVatUtility ? 'Statutory Utility VAT (0%):' : 'Standard Telecom VAT (15%):'}
              value={`${selectedToken.currency} ${(vatCents / 100).toFixed(2)}`}
            />
            <DataRow
              label="TOTAL INC. VAT:"
              value={`${selectedToken.currency} ${selectedToken.amount.toFixed(2)}`}
              highlight
            />

            <Button
              variant="secondary"
              size="lg"
              iconName="file"
              onPress={() => onShareInvoice(selectedToken)}
              style={analyticsStyles.shareInvoiceBtn}
            >
              Share receipt
            </Button>
          </Card.Content>
        </Card>
      ) : (
        <Card style={analyticsStyles.taxInvoiceCard}>
          <Card.Content>
            <Text style={{ color: palette.textSecondary, textAlign: 'center', padding: 20 }}>
              No settled transaction records available to generate a receipt.
            </Text>
          </Card.Content>
        </Card>
      )}
    </View>
  );
}
