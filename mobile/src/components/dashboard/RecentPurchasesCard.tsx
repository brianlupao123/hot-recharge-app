import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Card, Icon } from '../ui';
import { useHotTheme } from '../../context/ThemeContext';
import { StoredToken } from '../../services/api';
import { useDashboardStyles } from './dashboard.styles';

export interface RecentPurchasesCardProps {
  vaultItems: StoredToken[];
  onViewAll: () => void;
}

export function RecentPurchasesCard({ vaultItems, onViewAll }: RecentPurchasesCardProps) {
  const dashboardStyles = useDashboardStyles();
  const { colors } = useHotTheme();
  if (vaultItems.length === 0) return null;

  return (
    <View>
      <View style={dashboardStyles.recentHeaderRow}>
        <Text style={dashboardStyles.sectionTitle}>Recent purchases</Text>
        <TouchableOpacity onPress={onViewAll} accessibilityRole="button" accessibilityLabel="See all purchases in Vault" style={{ minHeight: 48, justifyContent: 'center' }}>
          <Text style={dashboardStyles.seeAllText}>See all in Vault</Text>
        </TouchableOpacity>
      </View>

      {vaultItems.slice(0, 3).map((item) => (
        <Card key={item.id} style={dashboardStyles.txCard}>
          <Card.Content>
            <View style={dashboardStyles.txRow}>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon name={item.type === 'ZESA' ? 'zap' : 'phone'} size={18} color={colors.accent} />
                  <Text style={dashboardStyles.txTitle}>
                    {item.type === 'ZESA' ? 'ZETDC electricity' : 'Mobile airtime'}
                  </Text>
                </View>
                <Text style={dashboardStyles.txTarget}>Target: {item.target}</Text>
                {item.token && (
                  <Text style={dashboardStyles.txToken}>Token: {item.token}</Text>
                )}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={dashboardStyles.txAmount}>${item.amount.toFixed(2)} {item.currency}</Text>
                {item.kwh && <Text style={dashboardStyles.txKwh}>{item.kwh} kWh</Text>}
              </View>
            </View>
          </Card.Content>
        </Card>
      ))}
    </View>
  );
}
