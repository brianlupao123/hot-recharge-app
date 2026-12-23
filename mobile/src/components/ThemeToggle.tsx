import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useHotTheme, type ThemePreference } from '../context/ThemeContext';
import { Tokens } from '../theme/tokens';
import { Icon } from './ui/Icon';

const options: Array<{ id: ThemePreference; label: string; hint: string }> = [
  { id: 'dark', label: 'Dark', hint: 'Dark theme' },
  { id: 'sunlight', label: 'Sunlight', hint: 'Bright high-contrast theme for outdoors' },
  { id: 'system', label: 'Match device', hint: 'Follow the device light or dark setting' }
];

/** Three-way appearance choice. Selected state is shown by fill, bold text and a check mark, not colour alone. */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { colors, preference, setPreference } = useHotTheme();
  if (compact) {
    // One button for tight spaces such as the top bar: each press moves to the next choice.
    const index = options.findIndex(option => option.id === preference);
    const current = options[index < 0 ? 0 : index];
    const next = options[(index + 1) % options.length];
    return (
      <Pressable onPress={() => setPreference(next.id)} accessibilityRole="button"
        accessibilityLabel={`Appearance: ${current.label}. Switch to ${next.label}`}
        style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 24, borderWidth: 1,
          borderColor: colors.controlBorder, backgroundColor: colors.surface }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: colors.textPrimary }}>{current.label}</Text>
      </Pressable>
    );
  }
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Appearance"
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Tokens.spacing.xs }}>
      {options.map(option => {
        const selected = preference === option.id;
        return (
          <Pressable key={option.id} onPress={() => setPreference(option.id)}
            accessibilityRole="radio" accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={option.label} accessibilityHint={option.hint}
            style={{
              minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 24,
              borderWidth: selected ? 2 : 1,
              borderColor: selected ? colors.accent : colors.controlBorder,
              backgroundColor: selected ? colors.accentSubtle : colors.surface
            }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {selected ? <Icon name="check" size={16} color={colors.accent} strokeWidth={3} /> : null}
              <Text style={{ fontSize: 14, color: selected ? colors.accent : colors.textPrimary, fontWeight: selected ? '800' : '600' }}>
                {option.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
