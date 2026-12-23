import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useHotTheme } from '../context/ThemeContext';
import { Button, Dialog, Icon, type IconName } from './ui';
import { toneColors } from '../theme/componentColors';
import type { StatusTone } from '../copy/plainWords';

interface Props {
  visible: boolean;
  running: boolean;
  message: string;
  /** What happens next, in plain words. Shown once the payment has stopped running. */
  nextStep?: string;
  tone?: StatusTone;
  onDismiss: () => void;
}

const TONE_ICON: Record<StatusTone, IconName> = { success: 'checkCircle', warning: 'clock', danger: 'xCircle', info: 'info' };

export default function PaymentStateMachineModal({ visible, running, message, nextStep, tone = 'info', onDismiss }: Props) {
  const { colors } = useHotTheme();
  const palette = toneColors(colors, tone);
  return (
    <Dialog
      visible={visible}
      title="Payment and settlement"
      onDismiss={onDismiss}
      dismissable={!running}
      actions={!running ? <Button onPress={onDismiss} accessibilityLabel="Close payment status">Close</Button> : undefined}
    >
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          {running
            ? <ActivityIndicator color={colors.accent} />
            : <Icon name={TONE_ICON[tone]} size={24} color={palette.text} />}
          <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontSize: 16, lineHeight: 24, color: colors.textPrimary }}>{message}</Text>
        </View>
        {!running && nextStep ? (
          <View style={{ backgroundColor: palette.bg, borderColor: palette.border, borderWidth: 1, borderRadius: 8, padding: 12 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: palette.text, marginBottom: 2 }}>What happens next</Text>
            <Text style={{ fontSize: 14, lineHeight: 20, color: palette.text }}>{nextStep}</Text>
          </View>
        ) : null}
      </View>
    </Dialog>
  );
}
