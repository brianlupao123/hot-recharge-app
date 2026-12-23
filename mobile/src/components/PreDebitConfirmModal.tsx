import React from 'react';
import { Text } from 'react-native';
import { Button, DataRow, Dialog, FieldTip } from './ui';
import { useHotTheme } from '../context/ThemeContext';
import { debitAccount, type DebitReview } from '../domain/validation/rechargeFormModel';
import { HELP } from '../copy/plainWords';

export function PreDebitConfirmModal({ review, onCancel, onConfirm }: {
  review: DebitReview | null; onCancel: () => void; onConfirm: () => void;
}) {
  const { colors } = useHotTheme();
  if (!review) return null;
  const account = debitAccount(review);
  return (
    <Dialog
      visible
      title="Review debit"
      onDismiss={onCancel}
      actions={
        <>
          <Button size="lg" variant="outline" onPress={onCancel} accessibilityLabel="Cancel debit">Cancel</Button>
          <Button size="lg" onPress={onConfirm} accessibilityLabel="Confirm and debit">Confirm &amp; Debit</Button>
        </>
      }
    >
      <DataRow label="Service" value={review.service + ' #' + review.productId} />
      <DataRow label="Recipient" value={review.recipient || 'Verified customer not required / unavailable'} />
      <DataRow label="Target" value={review.target} />
      <DataRow label="Payment method" value={review.paymentMethod} />
      <DataRow label="StockAccount" value={'#' + account.id + ' ' + account.name} />
      <DataRow label="Tax" value={account.isUtility ? '0% VAT · segregated utility' : '15% VAT · standard telecom'} />
      <DataRow label="Total debit" value={review.currency + ' ' + review.amount.toFixed(2)} highlight />
      <FieldTip title={HELP.stockAccounts.title}>{HELP.stockAccounts.body}</FieldTip>
      <Text style={{ color: colors.textSecondary, fontSize: 16, lineHeight: 24 }}>
        Check the recipient, amount, currency and payment method before you confirm this debit.
      </Text>
    </Dialog>
  );
}
