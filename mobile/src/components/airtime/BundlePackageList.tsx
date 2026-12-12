import React from 'react';
import { View, Text, TouchableOpacity, FlatList, Platform } from 'react-native';
import { Card, Badge, Container } from '../ui';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAirtimeStyles } from './airtime.styles';

export interface BundleItem {
  code: string;
  name: string;
  price: number;
  validity: string;
}

export interface BundlePackageListProps {
  bundles: BundleItem[];
  header: React.ReactElement;
  footer: React.ReactElement;
  selectedBundle: string;
  onSelectBundle: (code: string) => void;
}

export function BundlePackageList({
  bundles,
  header,
  footer,
  selectedBundle,
  onSelectBundle
}: BundlePackageListProps) {
  const airtimeStyles = useAirtimeStyles();
  const { bottom } = useSafeAreaInsets();
  return (
    <FlatList
      data={bundles}
      keyExtractor={item => item.code}
      extraData={selectedBundle}
      initialNumToRender={8}
      maxToRenderPerBatch={8}
      windowSize={5}
      removeClippedSubviews={Platform.OS === 'android'}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      contentContainerStyle={{ paddingBottom: Math.max(bottom, 24) }}
      ListHeaderComponent={<Container maxWidth={920}>{header}<Card.Header><Card.Title>Choose a data bundle</Card.Title></Card.Header></Container>}
      ListFooterComponent={<Container maxWidth={920}>{footer}</Container>}
      ListEmptyComponent={<Container maxWidth={920}><Card.Description>No bundle packages are available.</Card.Description></Container>}
      renderItem={({ item: bundle }) => {
          const isSelected = selectedBundle === bundle.code;
          return (
            <Container maxWidth={920}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              style={[airtimeStyles.bundleItem, isSelected && airtimeStyles.bundleItemActive]}
              onPress={() => onSelectBundle(bundle.code)}
            >
              <View style={{ flex: 1 }}>
                <Text style={[airtimeStyles.bundleName, isSelected && airtimeStyles.bundleNameActive]}>
                  {bundle.name}
                </Text>
                <Text style={airtimeStyles.bundleValidity}>Validity: {bundle.validity}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[airtimeStyles.bundlePrice, isSelected && airtimeStyles.bundlePriceActive]}>
                  ${bundle.price.toFixed(2)} USD
                </Text>
                {isSelected && <Badge variant="warning" label="SELECTED" size="sm" />}
              </View>
            </TouchableOpacity>
            </Container>
          );
      }}
    />
  );
}
