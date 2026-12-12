import React from 'react';
import { View, Text } from 'react-native';
import { Card, DataRow } from '../ui';
import { useHotTheme } from '../../context/ThemeContext';
import type { AnalyticsSummary } from '../../domain/entities/recharge';
import { useAnalyticsStyles } from './analytics.styles';

export function CategoryBreakdownCard({ analytics }: { analytics: AnalyticsSummary | null | undefined }) {
  const { colors } = useHotTheme();
  const styles = useAnalyticsStyles();
  const usd = (value: number) => 'USD ' + value.toFixed(2);
  const totals = (value: { USD: number; ZiG: number }) => usd(value.USD) + ' · ZiG ' + value.ZiG.toFixed(2);
  return (
    <Card style={styles.sectionCard}>
      <Card.Header><Card.Title>Spending by service</Card.Title></Card.Header>
      <Card.Content>
        {!analytics ? <Text style={{ color: colors.textSecondary }}>No spending data available.</Text> : (
          <View>
            <DataRow label="ZETDC (USD)" value={usd(analytics.zesaTotalUsd)} />
            <DataRow label="Airtime (USD)" value={usd(analytics.airtimeTotalUsd)} />
            <DataRow label="Bundles & PINs (USD)" value={usd(analytics.bundlesTotalUsd)} />
            <DataRow label="TelOne" value={totals(analytics.teloneTotal)} />
            <DataRow label="Nyaradzo" value={totals(analytics.nyaradzoTotal)} />
          </View>
        )}
      </Card.Content>
    </Card>
  );
}
