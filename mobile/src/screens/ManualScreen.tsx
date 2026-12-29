import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useHotTheme } from '../context/ThemeContext';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { Container, KeyboardSafeScroll, PageHeader, Card, Chip, Icon } from '../components/ui';
import { Tokens } from '../theme/tokens';
import { SCREEN_COPY } from '../copy/plainWords';
import { useManualViewModel } from '../viewmodels/useManualViewModel';

export default function ManualScreen() {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const vm = useManualViewModel();

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={720} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader eyebrow="Help" icon="file" title={SCREEN_COPY.manual.title} subtitle={SCREEN_COPY.manual.subtitle} />

        <Text accessibilityRole="header" style={styles.sectionTitle}>Quick buying steps</Text>
        {vm.quickGuides.map(guide => {
          const open = vm.openGuide === guide.key;
          return (
            <Card key={guide.key} style={styles.card}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={guide.title}
                accessibilityState={{ expanded: open }}
                onPress={() => vm.toggleGuide(guide.key)}
                style={styles.guideHeader}
              >
                <Icon name={guide.icon} size={22} color={palette.accent} />
                <Text style={styles.guideTitle}>{guide.title}</Text>
                <Icon name={open ? 'chevronDown' : 'chevronRight'} size={20} color={palette.textSecondary} />
              </TouchableOpacity>
              {open ? (
                <View style={styles.steps}>
                  {guide.steps.map((step, index) => (
                    <View key={step} style={styles.stepRow}>
                      <View style={styles.stepNumber}>
                        <Text style={styles.stepNumberText}>{index + 1}</Text>
                      </View>
                      <Text style={styles.stepText}>{step}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          );
        })}

        <Text accessibilityRole="header" style={styles.sectionTitle}>What the words mean</Text>
        <Card style={styles.card}>
          <Card.Content>
            {vm.glossary.map((entry, index) => (
              <View key={entry.term} style={[styles.glossaryRow, index > 0 && styles.glossaryDivider]}>
                <Text style={styles.term}>{entry.term}</Text>
                <Text style={styles.meaning}>{entry.meaning}</Text>
              </View>
            ))}
          </Card.Content>
        </Card>

        <Text accessibilityRole="header" style={styles.sectionTitle}>Guide for your account type</Text>
        <View style={styles.chipRow}>
          {vm.roles.map(role => (
            <Chip key={role} label={role} role="radio" selected={vm.role === role} onPress={() => vm.setRole(role)} />
          ))}
        </View>
        <Card style={styles.card}>
          <Card.Header>
            <Card.Title>{vm.roleGuide.role}</Card.Title>
            <Card.Description>{vm.roleGuide.headline}</Card.Description>
          </Card.Header>
          <Card.Content>
            {vm.roleGuide.tips.map(tip => (
              <View key={tip} style={styles.tipRow}>
                <Icon name="check" size={18} color={palette.successText} />
                <Text style={styles.tipText}>{tip}</Text>
              </View>
            ))}
          </Card.Content>
        </Card>
      </Container>
    </KeyboardSafeScroll>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.textPrimary,
    marginTop: Tokens.spacing.md,
    marginBottom: Tokens.spacing.sm
  },
  card: { marginBottom: Tokens.spacing.sm },
  guideHeader: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    paddingHorizontal: Tokens.spacing.md
  },
  guideTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: palette.textPrimary },
  steps: { paddingHorizontal: Tokens.spacing.md, paddingBottom: Tokens.spacing.md, gap: Tokens.spacing.sm },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Tokens.spacing.sm },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.accentSubtle
  },
  stepNumberText: { fontSize: 14, fontWeight: '800', color: palette.accent, fontVariant: ['tabular-nums'] },
  stepText: { flex: 1, fontSize: 16, lineHeight: 24, color: palette.textPrimary },
  glossaryRow: { paddingVertical: Tokens.spacing.sm, gap: 2 },
  glossaryDivider: { borderTopWidth: 1, borderTopColor: palette.surfaceBorder },
  term: { fontSize: 16, fontWeight: '800', color: palette.textPrimary },
  meaning: { fontSize: 14, lineHeight: 20, color: palette.textSecondary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Tokens.spacing.sm, marginBottom: Tokens.spacing.sm },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: Tokens.spacing.sm, paddingVertical: 4 },
  tipText: { flex: 1, fontSize: 14, lineHeight: 20, color: palette.textPrimary }
});
