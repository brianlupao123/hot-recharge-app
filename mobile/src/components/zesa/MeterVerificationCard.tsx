import React from 'react';
import { View, Text } from 'react-native';
import { Card, Input, Button, Badge } from '../ui';
import { useZesaStyles } from './zesa.styles';

export interface MeterVerificationCardProps {
  error?: string;
  meterNumber: string;
  onMeterChange: (val: string) => void;
  validating: boolean;
  customerInfo: any;
  verificationUnavailable?: string | null;
  isSandbox?: boolean;
  onScanPress: () => void;
}

export function MeterVerificationCard({
  error,
  meterNumber,
  onMeterChange,
  validating,
  customerInfo,
  verificationUnavailable,
  isSandbox,
  onScanPress
}: MeterVerificationCardProps) {
  const zesaStyles = useZesaStyles();
  return (
    <Card style={{ marginBottom: 16 }}>
      <Card.Header>
        <View style={zesaStyles.cardHeaderBetween}>
          <Card.Title>ZETDC Prepaid Meter</Card.Title>
          <Button variant="outline" size="sm" onPress={onScanPress}>
            📷 Scan Card
          </Button>
        </View>
        <Card.Description>Enter 11-digit meter number for mandatory holder verification</Card.Description>
      </Card.Header>
      <Card.Content>
        <Input
          label="Meter Number"
          required
          helperText="Enter all 11 digits without spaces."
          placeholder="Enter customer 11-digit ZETDC meter"
          value={meterNumber}
          error={error}
          onChangeText={onMeterChange}
          keyboardType="number-pad"
        />
        {isSandbox && (
          <Button variant="ghost" onPress={() => onMeterChange('04192837461')}>
            Use sandbox sample meter (04192837461)
          </Button>
        )}

        {validating && (
          <View style={zesaStyles.statusBox}>
            <Badge variant="info" label="Querying ZETDC Directory..." size="sm" />
          </View>
        )}

        {verificationUnavailable && !validating && (
          <View style={[zesaStyles.verifiedBox, { borderColor: 'rgba(245, 166, 35, 0.45)' }]}>
            <Badge variant="warning" label="VERIFICATION UNAVAILABLE" size="sm" />
            <Text style={[zesaStyles.verifiedAddress, { marginTop: 6 }]}>{verificationUnavailable}</Text>
          </View>
        )}

        {customerInfo && customerInfo.isValid && (
          <View style={zesaStyles.verifiedBox}>
            <View style={zesaStyles.verifiedTop}>
              <Text style={zesaStyles.verifiedName}>✓ {customerInfo.customerName}</Text>
              <Badge variant="success" label="VERIFIED METER" size="sm" />
            </View>
            {customerInfo.address && (
              <Text style={zesaStyles.verifiedAddress}>{customerInfo.address}</Text>
            )}
            {customerInfo.meterType && (
              <Text style={zesaStyles.verifiedMeter}>Meter Type: {customerInfo.meterType}</Text>
            )}
          </View>
        )}

        {customerInfo && !customerInfo.isValid && (
          <View style={[zesaStyles.verifiedBox, { borderColor: 'rgba(239, 68, 68, 0.5)' }]}>
            <View style={zesaStyles.verifiedTop}>
              <Text style={[zesaStyles.verifiedName, { color: '#EF4444' }]}>
                ✕ {customerInfo.customerName || 'Meter not verified'}
              </Text>
              <Badge variant="error" label="INVALID METER" size="sm" />
            </View>
          </View>
        )}
      </Card.Content>
    </Card>
  );
}
