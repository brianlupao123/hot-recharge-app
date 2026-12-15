import React from 'react';
import { Modal, Text, View } from 'react-native';
import { Button, Card, DataRow } from './ui';
import { useHotTheme } from '../context/ThemeContext';
import { debitAccount, type DebitReview } from '../domain/validation/rechargeFormModel';

export function PreDebitConfirmModal({ review, onCancel, onConfirm }: {
  review: DebitReview | null; onCancel: () => void; onConfirm: () => void;
}) {
  const { colors } = useHotTheme();
  if (!review) return null;
  const account = debitAccount(review);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.65)' }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 480 }}>
          <Card>
            <Card.Header><Card.Title>Review debit</Card.Title></Card.Header>
            <Card.Content>
              <DataRow label="Service" value={review.service + ' #' + review.productId} />
              <DataRow label="Recipient" value={review.recipient || 'Verified customer not required / unavailable'} />
              <DataRow label="Target" value={review.target} />
              <DataRow label="Payment method" value={review.paymentMethod} />
              <DataRow label="StockAccount" value={'#' + account.id + ' ' + account.name} />
              <DataRow label="Tax" value={account.isUtility ? '0% VAT · segregated utility' : '15% VAT · standard telecom'} />
              <DataRow label="Total debit" value={review.currency + ' ' + review.amount.toFixed(2)} highlight />
              <Text style={{ color: colors.textSecondary, marginBottom: 12 }}>
                Verify recipient, amount, currency, and payment method before approving this debit.
              </Text>
              <Button size="lg" onPress={onConfirm} accessibilityLabel="Confirm and debit">Confirm &amp; Debit</Button>
              <Button size="lg" variant="ghost" onPress={onCancel} accessibilityLabel="Cancel debit">Cancel</Button>
            </Card.Content>
          </Card>
        </View>
      </View>
    </Modal>
  );
}
