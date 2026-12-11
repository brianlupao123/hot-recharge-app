import type { StockAccountItem } from '../../domain/entities/recharge';

export const DEFAULT_STOCK_ACCOUNTS: StockAccountItem[] = [
  { accountTypeId: 1, name: 'ZiG', balance: 2850.00, currency: 'ZiG', isUtility: false, taxRule: 'Standard 15% VAT / Airtime & Bundles' },
  { accountTypeId: 2, name: 'ZiG Utility', balance: 18500.00, currency: 'ZiG', isUtility: true, taxRule: '0% VAT / IMTT Utility (ZETDC, Nyaradzo)' },
  { accountTypeId: 3, name: 'USD', balance: 142.50, currency: 'USD', isUtility: false, taxRule: 'Standard 15% VAT / Airtime, Bundles & TelOne' },
  { accountTypeId: 4, name: 'USD Utility', balance: 95.00, currency: 'USD', isUtility: true, taxRule: '0% VAT / IMTT Utility (ZETDC USD)' }
];

export const FALLBACK_PRODUCTS = [
  { productId: 100, name: 'Airtime USD (Universal Pinless)', accountTypeId: 3, category: 'Airtime', currency: 'USD', network: 'Universal', minimumRecharge: 0.1, maxRecharge: 300, targetType: 'Mobile Number', targetInfo: 'Recommended first V3 pinless product (AllNetworks)', requiredOptions: [] },
  { productId: 200, name: 'Airtime ZWG (Universal Pinless)', accountTypeId: 1, category: 'Airtime', currency: 'ZiG', network: 'Universal', minimumRecharge: 5, maxRecharge: 200000, targetType: 'Mobile Number', targetInfo: 'Universal ZWG/ZiG pinless airtime (AllNetworks)', requiredOptions: [] },
  { productId: 101, name: 'Econet USD Airtime', accountTypeId: 3, category: 'Airtime', currency: 'USD', network: 'Econet', minimumRecharge: 0.1, maxRecharge: 300, targetType: 'Econet Mobile Number', targetInfo: '077 / 078 subscriber', requiredOptions: [] },
  { productId: 7, name: 'Econet ZWG Airtime', accountTypeId: 1, category: 'Airtime', currency: 'ZiG', network: 'Econet', minimumRecharge: 5, maxRecharge: 200000, targetType: 'Econet Mobile Number', targetInfo: '077 / 078 ZiG pinless', requiredOptions: [] },
  { productId: 111, name: 'Econet USD Data&Bundles', accountTypeId: 3, category: 'Data & Bundles', currency: 'USD', network: 'Econet', minimumRecharge: 0.5, maxRecharge: 100, targetType: 'Econet Mobile Number', targetInfo: 'Dynamic bundle catalog (/query/stock/111)', hasDynamicStock: true, requiredOptions: [{ name: 'ProductCode', parameterType: 'string', description: 'Econet bundle code (e.g. W01, D07)' }] },
  { productId: 16, name: 'Econet ZWG Data&Bundles', accountTypeId: 1, category: 'Data & Bundles', currency: 'ZiG', network: 'Econet', minimumRecharge: 10, maxRecharge: 150000, targetType: 'Econet Mobile Number', targetInfo: 'Dynamic ZWG bundle catalog (/query/stock/16)', hasDynamicStock: true, requiredOptions: [{ name: 'ProductCode', parameterType: 'string', description: 'Econet ZWG bundle code' }] },
  { productId: 47, name: 'Econet SmartBiz USD', accountTypeId: 3, category: 'Data & Bundles', currency: 'USD', network: 'Econet', minimumRecharge: 5, maxRecharge: 250, targetType: 'Econet SmartBiz Line', targetInfo: 'Enterprise LTE/5G SmartBiz data packages', hasDynamicStock: true, requiredOptions: [{ name: 'ProductCode', parameterType: 'string', description: 'SmartBiz package code' }] },
  { productId: 102, name: 'NetOne USD Airtime', accountTypeId: 3, category: 'Airtime', currency: 'USD', network: 'NetOne', minimumRecharge: 0.5, maxRecharge: 300, targetType: 'NetOne Mobile Number', targetInfo: '071 subscriber', requiredOptions: [] },
  { productId: 8, name: 'NetOne ZWG Airtime', accountTypeId: 1, category: 'Airtime', currency: 'ZiG', network: 'NetOne', minimumRecharge: 5, maxRecharge: 200000, targetType: 'NetOne Mobile Number', targetInfo: '071 ZiG pinless', requiredOptions: [] },
  { productId: 35, name: 'NetOne USD PIN & Bundles', accountTypeId: 3, category: 'PIN Voucher', currency: 'USD', network: 'NetOne', minimumRecharge: 0.5, maxRecharge: 300, targetType: 'NetOne Mobile Number', targetInfo: 'Dispenses 16-digit voucher PIN or NetOne USD bundle', hasDynamicStock: true, requiredOptions: [{ name: 'ProductCode', parameterType: 'string', description: 'PIN denomination / bundle code' }] },
  { productId: 103, name: 'Telecel USD Airtime', accountTypeId: 3, category: 'Airtime', currency: 'USD', network: 'Telecel', minimumRecharge: 0.1, maxRecharge: 300, targetType: 'Telecel Mobile Number', targetInfo: '073 subscriber', requiredOptions: [] },
  { productId: 6, name: 'Telecel ZWG Airtime', accountTypeId: 1, category: 'Airtime', currency: 'ZiG', network: 'Telecel', minimumRecharge: 5, maxRecharge: 200000, targetType: 'Telecel Mobile Number', targetInfo: '073 ZiG pinless', requiredOptions: [] },
  { productId: 41, name: 'ZETDC USD (Prepaid Electricity)', accountTypeId: 4, category: 'Electricity', currency: 'USD', network: 'ZETDC', minimumRecharge: 5, maxRecharge: 10000, targetType: 'ZESA Meter Number', targetInfo: '11-digit meter number (0% VAT Utility Wallet #4)', supportsCustomerQuery: true, requiredOptions: [{ name: 'NotifyNumber', parameterType: 'string', description: 'SMS notification phone number' }] },
  { productId: 24, name: 'ZETDC ZWG (Prepaid Electricity)', accountTypeId: 2, category: 'Electricity', currency: 'ZiG', network: 'ZETDC', minimumRecharge: 50, maxRecharge: 10000000, targetType: 'ZESA Meter Number', targetInfo: '11-digit meter number (0% VAT Utility Wallet #2)', supportsCustomerQuery: true, requiredOptions: [{ name: 'NotifyNumber', parameterType: 'string', description: 'SMS notification phone number' }] },
  { productId: 40, name: 'TelOne USD (Broadband / Voice / LTE)', accountTypeId: 3, category: 'Broadband', currency: 'USD', network: 'TelOne', minimumRecharge: 5, maxRecharge: 500, targetType: 'TelOne Account / Landline', targetInfo: 'Landline or TelOne account (e.g. 0242700123)', hasDynamicStock: true, supportsCustomerQuery: true, requiredOptions: [{ name: 'ProductCode', parameterType: 'int', description: 'TelOne USD bundle code' }, { name: 'NotifyNumber', parameterType: 'string', description: 'Customer mobile for SMS receipt' }] },
  { productId: 31, name: 'TelOne Broadband (ZiG)', accountTypeId: 1, category: 'Broadband', currency: 'ZiG', network: 'TelOne', minimumRecharge: 10, maxRecharge: 200000, targetType: 'TelOne Account / Landline', targetInfo: 'TelOne ZiG broadband account', hasDynamicStock: true, supportsCustomerQuery: true, requiredOptions: [{ name: 'ProductCode', parameterType: 'int', description: 'TelOne ZiG bundle code' }, { name: 'NotifyNumber', parameterType: 'string', description: 'Notification number' }] },
  { productId: 30, name: 'TelOne Voice Fixed Line (ZiG)', accountTypeId: 1, category: 'Broadband', currency: 'ZiG', network: 'TelOne', minimumRecharge: 10, maxRecharge: 200000, targetType: 'TelOne Landline Number', targetInfo: 'Fixed landline voice bill settlement', supportsCustomerQuery: true, requiredOptions: [{ name: 'NotifyNumber', parameterType: 'string', description: 'Notification number' }] },
  { productId: 32, name: 'TelOne Blaze LTE (ZiG)', accountTypeId: 1, category: 'Broadband', currency: 'ZiG', network: 'TelOne', minimumRecharge: 10, maxRecharge: 200000, targetType: 'TelOne LTE Number', targetInfo: 'TelOne Blaze 4G LTE data account', hasDynamicStock: true, supportsCustomerQuery: true, requiredOptions: [{ name: 'ProductCode', parameterType: 'int', description: 'Blaze LTE package code' }] },
  { productId: 33, name: 'TelOne VoIP (ZiG)', accountTypeId: 1, category: 'Broadband', currency: 'ZiG', network: 'TelOne', minimumRecharge: 5, maxRecharge: 100000, targetType: 'TelOne VoIP Number', targetInfo: 'TelOne voice account', supportsCustomerQuery: true, requiredOptions: [{ name: 'NotifyNumber', parameterType: 'string', description: 'SMS receipt number' }] },
  { productId: 15, name: 'Nyaradzo Funeral Policy (ZiG)', accountTypeId: 2, category: 'Insurance', currency: 'ZiG', network: 'Nyaradzo', minimumRecharge: 10, maxRecharge: 10000000, targetType: 'Nyaradzo Policy Number', targetInfo: 'Policy number (e.g. NYR-884920) • Wallet #2 Utility ZiG', supportsCustomerQuery: true, requiredOptions: [{ name: 'NotifyNumber', parameterType: 'string', description: 'Policyholder mobile for SMS confirmation' }] },
  { productId: 42, name: 'Nyaradzo Funeral Policy (USD)', accountTypeId: 4, category: 'Insurance', currency: 'USD', network: 'Nyaradzo', minimumRecharge: 2, maxRecharge: 5000, targetType: 'Nyaradzo Policy Number', targetInfo: 'Policy number (e.g. NYR-884920) • Wallet #4 Utility USD', supportsCustomerQuery: true, requiredOptions: [{ name: 'NotifyNumber', parameterType: 'string', description: 'Policyholder mobile for SMS confirmation' }] }
];

export const FALLBACK_STOCK_BY_PRODUCT: Record<number, any[]> = {
  111: [
    { productId: 111, productCode: 'W01', name: 'WhatsApp Daily 100MB', description: '24 Hours Unlimited Chat', amount: 0.5, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'W07', name: 'WhatsApp Weekly 500MB', description: '7 Days Social Pack', amount: 1.5, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'W30', name: 'WhatsApp Monthly 1.5GB', description: '30 Days Social Pack', amount: 3.5, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'D01', name: 'SmartData Daily 1.25GB', description: '24 Hours High-Speed LTE', amount: 2.0, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'D07', name: 'SmartData Weekly 5GB', description: '7 Days All-Network Data', amount: 7.0, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'D30', name: 'SmartData Monthly 25GB', description: '30 Days Home/Office Data', amount: 25.0, currency: 'USD', walletTypeId: 3 }
  ],
  35: [
    { productId: 35, productCode: 'NET-PIN-1', name: 'NetOne $1 USD PIN Voucher', description: '16-digit scratch-card PIN', amount: 1.0, currency: 'USD', walletTypeId: 3 },
    { productId: 35, productCode: 'NET-PIN-2', name: 'NetOne $2 USD PIN Voucher', description: '16-digit scratch-card PIN', amount: 2.0, currency: 'USD', walletTypeId: 3 },
    { productId: 35, productCode: 'NET-PIN-5', name: 'NetOne $5 USD PIN Voucher', description: '16-digit scratch-card PIN', amount: 5.0, currency: 'USD', walletTypeId: 3 }
  ],
  40: [
    { productId: 40, productCode: '101', name: 'TelOne Home Basic 50GB', description: 'Monthly ADSL/Fiber Home Package', amount: 15.0, currency: 'USD', walletTypeId: 3 },
    { productId: 40, productCode: '102', name: 'TelOne Home Boost 120GB', description: 'Monthly 120GB Broadband Pack', amount: 30.0, currency: 'USD', walletTypeId: 3 },
    { productId: 40, productCode: '103', name: 'TelOne Blaze LTE 60GB', description: 'Wireless 4G LTE Data Bundle', amount: 25.0, currency: 'USD', walletTypeId: 3 }
  ],
  31: [
    { productId: 31, productCode: '201', name: 'TelOne ZiG Home 40GB', description: 'ZiG Monthly Broadband Bundle', amount: 450.0, currency: 'ZiG', walletTypeId: 1 },
    { productId: 31, productCode: '202', name: 'TelOne ZiG Fiber 100GB', description: 'ZiG High-Speed Fiber Bundle', amount: 950.0, currency: 'ZiG', walletTypeId: 1 }
  ]
};

export const FALLBACK_BUNDLES = [
        { code: 'W01', name: 'WhatsApp Daily 100MB', price: 0.5, validity: '24 Hours' },
        { code: 'W07', name: 'WhatsApp Weekly 500MB', price: 1.5, validity: '7 Days' },
        { code: 'W30', name: 'WhatsApp Monthly 1.5GB', price: 3.5, validity: '30 Days' },
        { code: 'D01', name: 'SmartData Daily 1.25GB', price: 2.0, validity: '24 Hours' },
        { code: 'D07', name: 'SmartData Weekly 5GB', price: 7.0, validity: '7 Days' },
        { code: 'D30', name: 'SmartData Monthly 25GB', price: 25.0, validity: '30 Days' }
];
