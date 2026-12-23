import React from 'react';
import { View, Text } from 'react-native';
import { Button, Badge, Icon } from '../ui';
import { classifyPurchaseOutcome, formatUnitsLabel } from '../../domain/services/purchaseOutcome';
import { useZesaStyles } from './zesa.styles';

export interface TokenSuccessModalProps {
  visible: boolean;
  onClose: () => void;
  tokenResult: any;
  meterNumber: string;
  onCopyToken: () => void;
  onShareToken: () => void;
}

export function TokenSuccessModal({
  visible,
  onClose,
  tokenResult,
  meterNumber,
  onCopyToken,
  onShareToken
}: TokenSuccessModalProps) {
  const zesaStyles = useZesaStyles();
  if (!visible) return null;

  const outcome = classifyPurchaseOutcome(tokenResult, 41);
  const hasRealToken = Boolean(tokenResult?.token);
  const reference = tokenResult?.agentReference || tokenResult?.reference || '—';

  return (
    <View style={zesaStyles.modalOverlay}>
      <View style={zesaStyles.modalCard}>
        <View style={zesaStyles.modalHeader}>
          <Badge
            variant={hasRealToken ? 'success' : 'warning'}
            label={hasRealToken ? 'TOKEN DISPENSED' : 'FULFILLMENT PENDING'}
            size="sm"
          />
          <Text style={zesaStyles.modalTitle}>
            {hasRealToken ? 'ZETDC electricity token' : 'Payment confirmed. Awaiting your token'}
          </Text>
          <Text style={zesaStyles.modalSub}>
            {hasRealToken
              ? 'Enter the 20 digits below into your prepaid meter keypad:'
              : `Do NOT pay again. Recover your token in Vault using Reference ${reference}:`}
          </Text>
        </View>

        <View style={zesaStyles.tokenBox}>
          <Text style={zesaStyles.tokenDigits}>
            {hasRealToken ? tokenResult.token : `Ref: ${reference}`}
          </Text>
        </View>

        <View style={zesaStyles.tokenMetaRow}>
          <Text style={zesaStyles.tokenMeta}>Units: {formatUnitsLabel(tokenResult?.kwh)}</Text>
          <Text style={zesaStyles.tokenMeta}>Meter: {tokenResult?.target || meterNumber}</Text>
        </View>
        <Text style={zesaStyles.vaultNote}>
          {tokenResult?.storageSaved === false
            ? tokenResult?.storageWarning
            : hasRealToken
            ? 'Saved to your account Vault'
            : outcome.detail}
        </Text>

        <View style={zesaStyles.actionButtonsRow}>
          {hasRealToken && (
            <Button variant="outline" size="md" iconName="copy" onPress={onCopyToken} style={zesaStyles.actionBtn}>
              Copy token
            </Button>
          )}
          <Button variant="secondary" size="md" iconName="message" onPress={onShareToken} style={zesaStyles.actionBtn}>
            Share receipt
          </Button>
        </View>

        <View style={zesaStyles.doneBtnBox}>
          <Button variant="primary" size="md" onPress={onClose}>
            Done
          </Button>
        </View>
      </View>
    </View>
  );
}
