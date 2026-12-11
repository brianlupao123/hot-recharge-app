import React from 'react';
import { ActivityIndicator, Button, Dialog, Portal, Text } from 'react-native-paper';

interface Props {
  visible: boolean;
  running: boolean;
  message: string;
  onDismiss: () => void;
}

export default function PaymentStateMachineModal({ visible, running, message, onDismiss }: Props) {
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} dismissable={!running}>
        <Dialog.Title>Payment and settlement</Dialog.Title>
        <Dialog.Content>
          {running && <ActivityIndicator />}
          <Text accessibilityLiveRegion="polite">{message}</Text>
        </Dialog.Content>
        {!running && <Dialog.Actions><Button onPress={onDismiss}>Close</Button></Dialog.Actions>}
      </Dialog>
    </Portal>
  );
}
