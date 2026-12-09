import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Tokens } from '../../theme/tokens';
import { dashboardStyles } from './dashboard.styles';

export interface ServiceGridProps {
  onNavigate: (screen: string, params?: any) => void;
}

export function ServiceGrid({ onNavigate }: ServiceGridProps) {
  return (
    <View>
      <Text style={dashboardStyles.sectionTitle}>Recharge Services</Text>
      <View style={dashboardStyles.tilesGrid}>
        {/* ZESA */}
        <TouchableOpacity
          style={[dashboardStyles.tile, { borderColor: Tokens.colors.zesaAmber }]}
          onPress={() => onNavigate('ZESA')}
        >
          <Text style={dashboardStyles.tileEmoji}>⚡</Text>
          <Text style={dashboardStyles.tileTitle}>ZESA Prepaid</Text>
          <Text style={dashboardStyles.tileSubtitle}>Instant 20-digit tokens</Text>
        </TouchableOpacity>

        {/* Airtime */}
        <TouchableOpacity
          style={[dashboardStyles.tile, { borderColor: Tokens.colors.hotRed }]}
          onPress={() => onNavigate('Airtime')}
        >
          <Text style={dashboardStyles.tileEmoji}>📱</Text>
          <Text style={dashboardStyles.tileTitle}>Airtime</Text>
          <Text style={dashboardStyles.tileSubtitle}>Econet, NetOne, Telecel</Text>
        </TouchableOpacity>

        {/* Bundles */}
        <TouchableOpacity
          style={[dashboardStyles.tile, { borderColor: Tokens.colors.hotGold }]}
          onPress={() => onNavigate('Airtime', { tab: 'bundles' })}
        >
          <Text style={dashboardStyles.tileEmoji}>🌐</Text>
          <Text style={dashboardStyles.tileTitle}>Data & Bundles</Text>
          <Text style={dashboardStyles.tileSubtitle}>WhatsApp, Monthly data</Text>
        </TouchableOpacity>

        {/* Offline Vault */}
        <TouchableOpacity
          style={[dashboardStyles.tile, { borderColor: Tokens.colors.zesaGreen }]}
          onPress={() => onNavigate('Vault')}
        >
          <Text style={dashboardStyles.tileEmoji}>🔒</Text>
          <Text style={dashboardStyles.tileTitle}>Tokens & PINs Vault</Text>
          <Text style={dashboardStyles.tileSubtitle}>Tokens, PINs & Last Txn Status</Text>
        </TouchableOpacity>

        {/* TelOne Fixed & Broadband */}
        <TouchableOpacity
          style={[dashboardStyles.tile, { borderColor: '#3B82F6' }]}
          onPress={() => onNavigate('Utilities', { provider: 'TELONE' })}
        >
          <Text style={dashboardStyles.tileEmoji}>📡</Text>
          <Text style={dashboardStyles.tileTitle}>TelOne</Text>
          <Text style={dashboardStyles.tileSubtitle}>Voice, Fiber & LTE (USD/ZiG)</Text>
        </TouchableOpacity>

        {/* Nyaradzo Funeral Policy */}
        <TouchableOpacity
          style={[dashboardStyles.tile, { borderColor: '#10B981' }]}
          onPress={() => onNavigate('Utilities', { provider: 'NYARADZO' })}
        >
          <Text style={dashboardStyles.tileEmoji}>🛡️</Text>
          <Text style={dashboardStyles.tileTitle}>Nyaradzo</Text>
          <Text style={dashboardStyles.tileSubtitle}>Funeral Policy Payments</Text>
        </TouchableOpacity>

        {/* All V3 Dynamic Products Explorer */}
        <TouchableOpacity
          style={[dashboardStyles.tile, { borderColor: '#8B5CF6', minWidth: '100%' }]}
          onPress={() => onNavigate('Catalog')}
        >
          <Text style={dashboardStyles.tileEmoji}>🧩</Text>
          <Text style={dashboardStyles.tileTitle}>All Live HOT V3 Products (Dynamic Explorer)</Text>
          <Text style={dashboardStyles.tileSubtitle}>
            Auto-renders requiredOptions, metaData & /query/stock packages across all V3 products
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
