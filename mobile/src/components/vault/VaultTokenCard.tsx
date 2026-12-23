import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Card, Button, Badge } from '../ui';
import type { StoredToken } from '../../domain/entities/recharge';
import { classifyPurchaseOutcome, formatUnitsLabel } from '../../domain/services/purchaseOutcome';
import { Tokens } from '../../theme/tokens';

export interface VaultTokenCardProps {
  item: StoredToken;
  onCopyToken: (token: string) => void;
  onShareToken: (item: StoredToken) => void;
  onRecheckStatus?: (item: StoredToken) => void;
  checking?: boolean;
}

export function VaultTokenCard({ item, onCopyToken, onShareToken, onRecheckStatus, checking }: VaultTokenCardProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const outcome = classifyPurchaseOutcome(item, item.productId);
  const isFailed = outcome.kind === 'DECLINED';
  const badgeLabel =
    item.type === 'ZESA'
      ? 'ZETDC PREPAID'
      : item.type === 'PIN'
      ? 'RECHARGE PIN'
      : item.type === 'NYARADZO'
      ? 'NYARADZO POLICY'
      : item.type === 'TELONE'
      ? 'TELONE BILL'
      : item.type === 'BUNDLE'
      ? 'DATA BUNDLE'
      : 'AIRTIME TOP-UP';

  const statusBadgeVariant =
    outcome.kind === 'DELIVERED'
      ? 'success'
      : outcome.kind === 'DECLINED'
      ? 'error'
      : 'warning';

  const statusBadgeText = {
    DELIVERED: 'DELIVERED',
    FULFILLMENT_PENDING: 'FULFILLMENT PENDING',
    RESERVED: 'RESERVED',
    PAUSED: 'PAUSED',
    QUEUED_OR_UNCERTAIN: item.status === 'FAILED' ? 'UNDER REVIEW' : 'CHECK STATUS',
    AWAITING_PROVIDER: 'AWAITING PROVIDER',
    REFUND_PENDING: 'REFUND PENDING',
    REFUNDED: 'REFUNDED',
    DECLINED: 'FAILED',
    DRAFT: 'DRAFT'
  }[outcome.kind];

  const provenanceLabel =
    item.verificationSource === 'SERVER_VERIFIED'
      ? `Server-verified${item.lastVerifiedAt ? ' · ' + new Date(item.lastVerifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}`
      : item.verificationSource === 'NOT_FOUND_ON_SERVER'
      ? 'Not found on server — recovery needed'
      : item.syncStatus === 'QUEUED_OFFLINE'
      ? 'Saved locally. Check status before paying again.'
      : 'Cached copy (tap Check Status to verify)';

  const secretCode = item.token || item.pin;

  return (
    <Card style={[styles.tokenCard, isFailed && { borderColor: palette.dangerBorder }]}>
      <Card.Header>
        <View style={styles.tokenCardTop}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Badge
                variant={item.type === 'ZESA' || item.type === 'PIN' ? 'warning' : 'info'}
                label={badgeLabel}
                size="sm"
              />
              <Badge
                variant={statusBadgeVariant}
                label={statusBadgeText}
                size="sm"
              />
            </View>
            <Text style={styles.customerName}>{item.customerName || 'Customer name unavailable'}</Text>
            <Text style={styles.targetNum}>Target: {item.target}</Text>
            <Text style={styles.agentRef}>Ref: {item.agentReference || item.id}</Text>
            <Text style={styles.provenanceText}>{provenanceLabel}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.tokenAmount, isFailed && { color: palette.dangerText }]}>
              {item.currency === 'USD' ? `$${item.amount.toFixed(2)}` : `${item.amount.toFixed(2)} ZiG`}
            </Text>
            <Text style={styles.tokenTime}>
              {new Date(item.timestamp).toLocaleDateString()} {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
        </View>
      </Card.Header>
      <Card.Content>
        {secretCode && (
          <View style={styles.tokenDisplayBox}>
            <Text style={styles.tokenLabel}>
              {item.pin ? '16-DIGIT RECHARGE VOUCHER PIN' : '20-DIGIT KEYPAD RECHARGE TOKEN'}
            </Text>
            <Text style={styles.tokenDigits}>{secretCode}</Text>
            <View style={styles.tokenMetaRow}>
              <Text style={styles.tokenKwh}>
                {item.pin ? `Serial: ${item.pinSerial || 'Unavailable'}` : `Units: ${formatUnitsLabel(item.kwh)}`}
              </Text>
              <Text style={styles.receiptText}>Receipt: {item.receiptNumber}</Text>
            </View>
          </View>
        )}

        {outcome.kind === 'FULFILLMENT_PENDING' && (
          <View style={styles.pendingBox}>
            <Text style={styles.pendingText}>{outcome.detail}</Text>
          </View>
        )}

        {isFailed && item.message && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>Failure Reason: {item.message}</Text>
          </View>
        )}

        <View style={styles.actionsRow}>
          {secretCode && (
            <Button
              variant="outline"
              size="sm"
              iconName="copy"
              onPress={() => onCopyToken(secretCode)}
              style={styles.actionBtn}
            >
              Copy {item.pin ? 'PIN' : 'digits'}
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            iconName="message"
            onPress={() => onShareToken(item)}
            style={styles.actionBtn}
          >
            Share
          </Button>
          {onRecheckStatus && (
            <Button
              variant="ghost"
              size="sm"
              loading={checking}
              onPress={() => onRecheckStatus(item)}
              style={styles.actionBtn}
            >
              {outcome.requiresFulfillmentRecovery ? 'Recover / Verify' : 'Check Status'}
            </Button>
          )}
        </View>
      </Card.Content>
    </Card>
  );
}

const createStyles = (palette: HotPalette) =>
  StyleSheet.create({
    tokenCard: {
      marginBottom: Tokens.spacing.md,
      borderColor: palette.surfaceBorder
    },
    tokenCardTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start'
    },
    customerName: {
      fontSize: 15,
      fontWeight: '800',
      color: palette.textPrimary,
      marginTop: 8
    },
    targetNum: {
      fontSize: 14,
      color: palette.textSecondary,
      marginTop: 2
    },
    agentRef: {
      fontSize: 14,
      color: palette.textMuted,
      marginTop: 2
    },
    provenanceText: {
      fontSize: 14,
      color: palette.hotGold,
      marginTop: 3,
      fontWeight: '600'
    },
    tokenAmount: {
      fontSize: 18,
      fontWeight: '900',
      color: palette.zesaGreen
    },
    tokenTime: {
      fontSize: 14,
      color: palette.textMuted,
      marginTop: 4
    },
    tokenDisplayBox: {
      backgroundColor: palette.surfaceElevated,
      borderRadius: Tokens.radii.md,
      padding: Tokens.spacing.md,
      borderWidth: 1,
      borderColor: palette.warningBorder,
      marginBottom: Tokens.spacing.md
    },
    tokenLabel: {
      fontSize: 14,
      fontWeight: '800',
      color: palette.hotGold,
      letterSpacing: 0.8,
      marginBottom: 6
    },
    tokenDigits: {
      fontSize: 18,
      fontWeight: '900',
      color: palette.textPrimary,
      letterSpacing: 1.5
    },
    tokenMetaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 8
    },
    tokenKwh: {
      fontSize: 14,
      fontWeight: '700',
      color: palette.zesaGreen
    },
    receiptText: {
      fontSize: 14,
      color: palette.textSecondary
    },
    pendingBox: {
      backgroundColor: palette.warningBg,
      borderWidth: 1,
      borderColor: palette.warningBorder,
      borderRadius: Tokens.radii.sm,
      padding: 10,
      marginBottom: Tokens.spacing.sm
    },
    pendingText: {
      fontSize: 14,
      color: palette.textPrimary
    },
    errorBox: {
      backgroundColor: palette.dangerBg,
      borderWidth: 1,
      borderColor: palette.dangerBorder,
      borderRadius: Tokens.radii.sm,
      padding: 10,
      marginBottom: Tokens.spacing.sm
    },
    errorText: {
      fontSize: 14,
      color: palette.dangerText
    },
    actionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 4
    },
    actionBtn: {
      flex: 1,
      minWidth: 110
    }
  });
