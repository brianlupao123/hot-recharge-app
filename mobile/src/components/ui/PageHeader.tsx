import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import { Tokens } from '../../theme/tokens';
import { Badge, BadgeVariant } from './Badge';
import { Icon, type IconName } from './Icon';

export interface PageHeaderBadge {
  label: string;
  variant?: BadgeVariant;
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  badges?: PageHeaderBadge[];
  /** Short label above the title, in the accent colour. Says which area of the app this is. */
  eyebrow?: string;
  /** Icon in a tinted tile beside the title. Decorative: the title already says what the page is. */
  icon?: IconName;
  /** Optional content under the text, for example a status line or a single action. */
  aside?: React.ReactNode;
}

/**
 * Page banner: a surface card with a 4 dp accent rule on the left.
 * Eyebrow, icon tile and aside follow the Orac-IOS PageHeaderBanner pattern.
 */
export function PageHeader({ title, subtitle, badges, eyebrow, icon, aside }: PageHeaderProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  return (
    <View style={styles.header}>
      <View style={styles.row}>
        {icon ? (
          <View style={styles.iconTile}>
            <Icon name={icon} size={24} color={palette.accent} />
          </View>
        ) : null}
        <View style={styles.text}>
          {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
          {badges && badges.length > 0 && (
            <View style={styles.badgeRow}>
              {badges.map((b, i) => (
                <Badge key={i} variant={b.variant || 'brand'} label={b.label} size="sm" />
              ))}
            </View>
          )}
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.sub}>{subtitle}</Text> : null}
        </View>
      </View>
      {aside ? <View style={styles.aside}>{aside}</View> : null}
    </View>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  header: {
    marginBottom: Tokens.spacing.lg,
    padding: Tokens.spacing.md,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: palette.surfaceBorder,
    borderLeftColor: palette.accent,
    borderRadius: Tokens.radii.sm
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Tokens.spacing.md
  },
  iconTile: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Tokens.radii.sm,
    backgroundColor: palette.accentSubtle
  },
  text: {
    flex: 1,
    minWidth: 0
  },
  eyebrow: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.accent,
    marginBottom: 2
  },
  badgeRow: {
    flexDirection: 'row',
    gap: Tokens.spacing.xs,
    marginBottom: Tokens.spacing.xs,
    flexWrap: 'wrap'
  },
  title: {
    fontSize: Tokens.typography?.titleLarge?.fontSize || 22,
    fontWeight: (Tokens.typography?.titleLarge?.fontWeight as any) || '800',
    color: palette.textPrimary,
    letterSpacing: -0.5
  },
  sub: {
    fontSize: Tokens.typography?.bodyMedium?.fontSize || 14,
    color: palette.textSecondary,
    marginTop: 4,
    lineHeight: 20
  },
  aside: {
    marginTop: Tokens.spacing.sm
  }
});
