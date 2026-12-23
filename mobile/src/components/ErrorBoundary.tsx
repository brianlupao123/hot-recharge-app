import React, { Component, ErrorInfo, ReactNode } from 'react';
import { View, Text } from 'react-native';
import { useHotTheme } from '../context/ThemeContext';
import { Button } from './ui/Button';
import { Icon } from './ui/Icon';
import { Tokens } from '../theme/tokens';
import { toneColors } from '../theme/componentColors';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/** Recovery card. A function component so it can read the active theme; the boundary itself must be a class. */
function RecoveryCard({ error, onReset }: { error: Error | null; onReset: () => void }) {
  const { colors } = useHotTheme();
  const danger = toneColors(colors, 'danger');
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
      <View accessibilityRole="alert" style={{ backgroundColor: colors.surface, padding: 28, borderRadius: Tokens.radii.lg,
        borderWidth: 1, borderColor: colors.surfaceBorderStrong, alignItems: 'center', maxWidth: 440, width: '100%' }}>
        <View style={{ marginBottom: 12 }}><Icon name="shieldCheck" size={44} color={colors.accent} /></View>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.textPrimary, textAlign: 'center', marginBottom: 8 }}>
          Something went wrong
        </Text>
        <Text style={{ fontSize: 16, color: colors.textSecondary, textAlign: 'center', lineHeight: 24, marginBottom: 16 }}>
          This screen stopped working. Your wallet balance and the tokens saved in your Vault are safe. Restart the screen to carry on.
        </Text>
        {error && (
          <View style={{ backgroundColor: danger.bg, padding: 10, borderRadius: Tokens.radii.sm, borderWidth: 1,
            borderColor: danger.border, marginBottom: 16, width: '100%' }}>
            <Text style={{ fontSize: 14, color: danger.text, fontFamily: 'monospace' }}>{error.message}</Text>
          </View>
        )}
        <Button onPress={onReset} accessibilityLabel="Restart screen">Restart screen</Button>
      </View>
    </View>
  );
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary] Uncaught application exception:', error, errorInfo);
  }

  public resetError = () => {
    this.setState({ hasError: false, error: null });
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return <RecoveryCard error={this.state.error} onReset={this.resetError} />;
    }

    return this.props.children;
  }
}
