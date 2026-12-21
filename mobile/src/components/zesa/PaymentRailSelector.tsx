import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Button, Card } from '../ui';
import type { PaymentRailType } from '../../domain/entities/recharge';
export type { PaymentRailType } from '../../domain/entities/recharge';
import { useZesaStyles } from './zesa.styles';

export interface PaymentRailSelectorProps {
  methods: string[];
  message: string;
  refresh: () => void;
  selectedRail: PaymentRailType;
  onSelectRail: (rail: PaymentRailType) => void;
}

const RAILS: { id: PaymentRailType; label: string }[] = [
  { id: 'EcoCash', label: 'EcoCash USD/ZiG' },
  { id: 'OneMoney', label: 'OneMoney' },
  { id: 'InnBucks', label: 'InnBucks' },
  { id: 'Wallet', label: 'In-App Wallet' }
];

export function PaymentRailSelector({ methods, message, refresh, selectedRail, onSelectRail }: PaymentRailSelectorProps) {
  const zesaStyles = useZesaStyles();
  return (
    <Card style={{ marginBottom: 16 }}>
      <Card.Header>
        <Card.Title>Settlement Payment Method</Card.Title>
        <Card.Description>{message}</Card.Description>
      </Card.Header>
      <Card.Content>
        {!methods.length && <Button size="lg" variant="primary" onPress={refresh}>Refresh payment methods</Button>}
        <View style={zesaStyles.paymentRails}>
          {RAILS.filter(rail => methods.includes(rail.id)).map((rail) => (
            <TouchableOpacity
              key={rail.id}
              style={[zesaStyles.railItem, selectedRail === rail.id && zesaStyles.railItemActive]}
              onPress={() => onSelectRail(rail.id)}
            >
              <Text style={[zesaStyles.railText, selectedRail === rail.id && zesaStyles.railTextActive]}>
                {rail.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card.Content>
    </Card>
  );
}
