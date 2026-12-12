import React from 'react';
import { View, Text } from 'react-native';
import { Card, Input, Badge } from '../ui';
import { CurrencyType } from '../../types';
import type { CarrierInfo } from '../../domain/entities/recharge';
export type { CarrierInfo } from '../../domain/entities/recharge';
import { useAirtimeStyles } from './airtime.styles';

export interface CarrierInputCardProps {
  error?: string;
  phoneNumber: string;
  onPhoneChange: (val: string) => void;
  carrier: CarrierInfo;
  currency: CurrencyType;
}

export function CarrierInputCard({
  error,
  phoneNumber,
  onPhoneChange,
  carrier,
  currency
}: CarrierInputCardProps) {
  const airtimeStyles = useAirtimeStyles();
  return (
    <Card style={airtimeStyles.sectionCard}>
      <Card.Header>
        <Card.Title>Recipient Handset</Card.Title>
        <Card.Description>Enter 10-digit mobile number with carrier auto-detection</Card.Description>
      </Card.Header>
      <Card.Content>
        <Input
          label="Mobile Number"
          required
          helperText="Econet 077/078, NetOne 071, Telecel 073. Product #100 works across all networks."
          placeholder="e.g. 0784529134"
          value={phoneNumber}
          error={error}
          onChangeText={onPhoneChange}
          keyboardType="phone-pad"
        />

        {/* Carrier Detection Badge */}
        <View style={airtimeStyles.carrierRow}>
          <View style={[airtimeStyles.carrierDot, { backgroundColor: carrier.color }]} />
          <Text style={[airtimeStyles.carrierText, { color: carrier.color }]}>
            {carrier.name}
          </Text>
          <Badge variant="neutral" label={currency} size="sm" />
        </View>
      </Card.Content>
    </Card>
  );
}
