import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, View, StyleSheet, StyleProp, ViewStyle, DimensionValue } from 'react-native';
import { useHotTheme } from '../../context/ThemeContext';
import { Tokens } from '../../theme/tokens';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** Placeholder block. Pulses gently, and stays still when the device asks for reduced motion. */
export function Skeleton({ width = '100%', height = 16, radius = Tokens.radii.xs, style }: SkeletonProps) {
  const { colors } = useHotTheme();
  const pulse = useRef(new Animated.Value(0.55)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (reduceMotion) { pulse.setValue(0.7); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true })
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse, reduceMotion]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius, backgroundColor: colors.surfaceHighlight, opacity: pulse }, style]}
    />
  );
}

/** A card-shaped group of skeleton lines. Announces "Loading" once so the wait is not silent. */
export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  const { colors } = useHotTheme();
  return (
    <View
      accessible
      accessibilityLabel="Loading"
      accessibilityLiveRegion="polite"
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.surfaceBorder }]}
    >
      <Skeleton width="45%" height={20} />
      {Array.from({ length: lines }, (_, index) => <Skeleton key={index} width={index === lines - 1 ? '70%' : '100%'} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: Tokens.spacing.md, borderRadius: Tokens.radii.md, borderWidth: 1, gap: Tokens.spacing.sm, marginBottom: Tokens.spacing.md }
});
