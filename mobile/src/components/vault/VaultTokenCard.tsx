import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Card, Button, Badge } from '../ui';
import { StoredToken } from '../../services/api';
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
  const isFailed = item.status === 'FAILED';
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

  const secretCode = item.token || item.pin;

  return (
    <Card style={[styles.tokenCard, isFailed && { borderColor: 'rgba(239, 68, 68, 0.5)' }]}>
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
                variant={isFailed ? 'error' : 'success'}
                label={isFailed ? 'FAILED' : item.status || 'SUCCESS'}
                size="sm"
              />
            </View>
            <Text style={styles.customerName}>{item.customerName || 'Registered Account'}</Text>
            <Text style={styles.targetNum}>Target: {item.target}</Text>
            {item.agentReference && (
              <Text style={styles.agentRef}>Ref: {item.agentReference}</Text>
            )}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={[styles.tokenAmount, isFailed && { color: '#EF4444' }]}>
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
                {item.pin ? `Serial: ${item.pinSerial || 'EVD-PIN'}` : `⚡ ${item.kwh || 114.5} kWh Units`}
              </Text>
              <Text style={styles.receiptText}>Receipt: {item.receiptNumber}</Text>
            </View>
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
              onPress={() => onCopyToken(secretCode)}
              style={styles.actionBtn}
            >
              📋 Copy {item.pin ? 'PIN' : 'Digits'}
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onPress={() => onShareToken(item)}
            style={styles.actionBtn}
          >
            💬 Share
          </Button>
          {onRecheckStatus && (
            <Button
              variant="outline"
              size="sm"
              loading={checking}
              onPress={() => onRecheckStatus(item)}
              style={styles.actionBtn}
            >
              🔄 Check Status
            </Button>
          )}
        </View>
      </Card.Content>
    </Card>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  tokenCard: {
    marginBottom: Tokens.spacing.md
  },
  tokenCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start'
  },
  customerName: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.textPrimary,
    marginTop: 6
  },
  targetNum: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
    fontFamily: 'monospace'
  },
  agentRef: {
    fontSize: 10,
    color: palette.textMuted,
    marginTop: 2,
    fontFamily: 'monospace'
  },
  tokenAmount: {
    fontSize: 17,
    fontWeight: '900',
    color: palette.hotGold
  },
  tokenTime: {
    fontSize: 11,
    color: palette.textMuted,
    marginTop: 2
  },
  tokenDisplayBox: {
    backgroundColor: '#0A0C10',
    borderRadius: Tokens.radii.md,
    padding: Tokens.spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(245, 166, 35, 0.4)',
    marginVertical: Tokens.spacing.sm
  },
  tokenLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: palette.hotGold,
    letterSpacing: 1,
    marginBottom: 4
  },
  tokenDigits: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FFFFFF',
    fontFamily: 'monospace',
    letterSpacing: 1.5
  },
  tokenMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8
  },
  tokenKwh: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.zesaGreen
  },
  receiptText: {
    fontSize: 11,
    color: palette.textMuted,
    fontFamily: 'monospace'
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: Tokens.radii.sm,
    padding: Tokens.spacing.sm,
    marginVertical: Tokens.spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)'
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 12
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Tokens.spacing.sm,
    flexWrap: 'wrap'
  },
  actionBtn: {
    flex: 1,
    minWidth: 100
  }
});
