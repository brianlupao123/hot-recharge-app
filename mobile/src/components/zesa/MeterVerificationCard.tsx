import React from 'react';
import { View, Text } from 'react-native';
import { Card, Input, Button, Badge, Icon } from '../ui';
import { useZesaStyles } from './zesa.styles';
import { useHotTheme } from '../../context/ThemeContext';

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
  const { colors: palette } = useHotTheme();
  return (
    <Card style={{ marginBottom: 16 }}>
      <Card.Header>
        <View style={zesaStyles.cardHeaderBetween}>
          <Card.Title>Prepaid meter</Card.Title>
          <Button variant="outline" size="sm" iconName="camera" onPress={onScanPress}>
            Scan card
          </Button>
        </View>
        <Card.Description>Enter the 11-digit meter number. We check the name on the meter before you pay.</Card.Description>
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
          <View style={[zesaStyles.verifiedBox, { borderColor: palette.warningBorder }]}>
            <Badge variant="warning" label="VERIFICATION UNAVAILABLE" size="sm" />
            <Text style={[zesaStyles.verifiedAddress, { marginTop: 6 }]}>{verificationUnavailable}</Text>
          </View>
        )}

        {customerInfo && customerInfo.isValid && (
          <View style={zesaStyles.verifiedBox}>
            <View style={zesaStyles.verifiedTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Icon name="checkCircle" size={20} color={palette.successText} />
                <Text style={[zesaStyles.verifiedName, { flexShrink: 1 }]}>{customerInfo.customerName}</Text>
              </View>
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
          <View style={[zesaStyles.verifiedBox, { borderColor: palette.dangerBorder }]}>
            <View style={zesaStyles.verifiedTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Icon name="xCircle" size={20} color={palette.dangerText} />
                <Text style={[zesaStyles.verifiedName, { color: palette.dangerText, flexShrink: 1 }]}>
                  {customerInfo.customerName || 'Meter not verified'}
                </Text>
              </View>
              <Badge variant="error" label="INVALID METER" size="sm" />
            </View>
          </View>
        )}
      </Card.Content>
    </Card>
  );
}
