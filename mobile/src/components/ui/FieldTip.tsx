import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';
import { Icon } from './Icon';
import { Dialog } from './Dialog';
import { Button } from './Button';

export interface FieldTipProps {
  /** Short heading, for example "What is a StockAccount?". */
  title: string;
  /** Plain-words explanation. Technical detail belongs here, not in the label. */
  children: React.ReactNode;
  /** Spoken name of the "?" button. Defaults to "Help: <title>". */
  label?: string;
}

/**
 * The "?" helper. The button has a 48 dp target, opens on tap or Enter and closes with Escape, Android back, the scrim or "Got it".
 */
export function FieldTip({ title, children, label }: FieldTipProps) {
  const { colors } = useHotTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={label ?? `Help: ${title}`}
        hitSlop={8}
        style={styles.target}
      >
        <View style={[styles.mark, { borderColor: colors.controlBorder, backgroundColor: colors.surface }]}>
          <Icon name="help" size={16} color={colors.textSecondary} />
        </View>
      </Pressable>
      <Dialog
        visible={open}
        title={title}
        onDismiss={() => setOpen(false)}
        actions={<Button onPress={() => setOpen(false)} accessibilityLabel="Close help">Got it</Button>}
      >
        {typeof children === 'string'
          ? <Text style={[styles.text, { color: colors.textSecondary }]}>{children}</Text>
          : children}
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  target: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 16, lineHeight: 24 }
});
