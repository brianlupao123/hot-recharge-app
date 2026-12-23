import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useHotTheme } from './ThemeContext';
import { Tokens } from '../theme/tokens';
import { toneColors, type Tone } from '../theme/componentColors';
import { Icon, type IconName } from '../components/ui/Icon';

export interface ToastOptions {
  message: string;
  tone?: Tone;
  /** For reversible actions: show "Undo" instead of asking "Are you sure?" first. */
  actionLabel?: string;
  onAction?: () => void;
  /** Milliseconds before it hides. Toasts with an action stay longer by default. */
  durationMs?: number;
}

interface ToastApi {
  show: (options: ToastOptions) => void;
  dismiss: () => void;
}

const ToastContext = createContext<ToastApi>({ show: () => undefined, dismiss: () => undefined });

const ICON: Record<Tone, IconName> = { success: 'checkCircle', warning: 'alert', danger: 'xCircle', info: 'info' };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useHotTheme();
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastOptions | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setToast(null);
  }, []);

  const show = useCallback((options: ToastOptions) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(options);
    timer.current = setTimeout(dismiss, options.durationMs ?? (options.actionLabel ? 8000 : 5000));
  }, [dismiss]);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);
  const tone = toast ? toneColors(colors, toast.tone ?? 'info') : null;

  return (
    <ToastContext.Provider value={api}>
      {children}
      {toast && tone ? (
        <View pointerEvents="box-none" style={[styles.host, { bottom: Math.max(insets.bottom, 12) + 76 }]}>
          <View
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.toast, { backgroundColor: colors.surfaceHighlight, borderColor: tone.border }]}
          >
            <Icon name={ICON[toast.tone ?? 'info']} size={22} color={tone.text} />
            <Text style={[styles.message, { color: colors.textPrimary }]}>{toast.message}</Text>
            {toast.actionLabel && toast.onAction ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => { const run = toast.onAction; dismiss(); run?.(); }}
                style={styles.action}
              >
                <Text style={[styles.actionText, { color: colors.accent }]}>{toast.actionLabel}</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Dismiss message" onPress={dismiss} style={styles.close}>
              <Icon name="x" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: Tokens.spacing.md },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    width: '100%',
    maxWidth: 520,
    paddingLeft: Tokens.spacing.md,
    borderRadius: Tokens.radii.sm,
    borderWidth: 1,
    ...Tokens.shadows.modal
  },
  message: { flex: 1, fontSize: 16, lineHeight: 22, paddingVertical: 12 },
  action: { minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: 8 },
  actionText: { fontSize: 16, fontWeight: '800', textDecorationLine: 'underline' },
  close: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' }
});
