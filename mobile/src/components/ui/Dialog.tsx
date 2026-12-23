import React from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';
import { Tokens } from '../../theme/tokens';
import { Button } from './Button';

export interface DialogProps {
  visible: boolean;
  title: string;
  onDismiss: () => void;
  /** False while work is running, so the dialog cannot be closed by accident (scrim tap, Escape, Android back). */
  dismissable?: boolean;
  children?: React.ReactNode;
  /** Footer actions, usually one or two Buttons. */
  actions?: React.ReactNode;
}

/**
 * The one dialog for the app. Replaces react-native-paper's Dialog so it follows Dark, Sunlight and Match Device.
 * Escape and Android back call onDismiss; a tap on the scrim does too, unless dismissable is false.
 */
export function Dialog({ visible, title, onDismiss, dismissable = true, children, actions }: DialogProps) {
  const { colors } = useHotTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismissable ? onDismiss : undefined} statusBarTranslucent>
      <Pressable
        accessible={false}
        style={[styles.scrim, { backgroundColor: colors.scrim }]}
        onPress={dismissable ? onDismiss : undefined}
      >
        <Pressable
          accessibilityViewIsModal
          accessibilityLabel={title}
          onPress={() => undefined}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorderStrong }]}
        >
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          <ScrollView style={styles.body} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {actions ? <View style={styles.actions}>{actions}</View> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** `danger` for sign out, delete and anything hard to undo. */
  tone?: 'primary' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}

/** Ask once, in plain words, with the safe choice first in reading order and the consequence in the button label. */
export function ConfirmDialog({ visible, title, message, confirmLabel, cancelLabel = 'Cancel', tone = 'primary', onConfirm, onCancel }: ConfirmDialogProps) {
  const { colors } = useHotTheme();
  return (
    <Dialog
      visible={visible}
      title={title}
      onDismiss={onCancel}
      actions={
        <>
          <Button variant="outline" onPress={onCancel}>{cancelLabel}</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onPress={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Tokens.spacing.lg },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    borderRadius: Tokens.radii.lg,
    borderWidth: 1,
    padding: Tokens.spacing.lg,
    gap: Tokens.spacing.sm
  },
  title: { fontSize: 20, fontWeight: '800' },
  body: { flexGrow: 0 },
  message: { fontSize: 16, lineHeight: 24 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: Tokens.spacing.sm, marginTop: Tokens.spacing.sm }
});
