import { Linking } from 'react-native';

export const dialHotUssd = () => Linking.openURL('tel:*180%23');
export const textHotSms = () => Linking.openURL('sms:180');
