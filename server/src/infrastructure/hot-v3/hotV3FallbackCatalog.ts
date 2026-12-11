import { Product, CustomerVerification, StockAccountBalance, StockItem } from '../../domain/entities/hotV3';

export const STOCK_ACCOUNTS_DEFAULT: StockAccountBalance[] = [
  {
    accountTypeId: 1,
    name: 'ZiG',
    balance: 2850.00,
    currency: 'ZiG',
    isUtility: false,
    taxRule: 'Standard 15% VAT / Airtime & Bundles'
  },
  {
    accountTypeId: 2,
    name: 'ZiG Utility',
    balance: 18500.00,
    currency: 'ZiG',
    isUtility: true,
    taxRule: '0% VAT / IMTT Utility Wallet (ZETDC, Nyaradzo)'
  },
  {
    accountTypeId: 3,
    name: 'USD',
    balance: 142.50,
    currency: 'USD',
    isUtility: false,
    taxRule: 'Standard 15% VAT / Airtime, Bundles & TelOne'
  },
  {
    accountTypeId: 4,
    name: 'USD Utility',
    balance: 95.00,
    currency: 'USD',
    isUtility: true,
    taxRule: '0% VAT / IMTT Utility Wallet (ZETDC USD)'
  }
];

const BASE_PRODUCTS: Product[] = [
  // Recommended First Integration: Universal USD Pinless Airtime
  {
    productId: 100,
    name: 'Airtime USD (Universal Pinless)',
    accountTypeId: 3,
    category: 'Airtime',
    currency: 'USD',
    network: 'Universal',
    minimumRecharge: 0.1,
    maxRecharge: 300.0,
    targetType: 'Mobile Number',
    targetInfo: 'Auto-routes USD pinless airtime across Econet, NetOne, and Telecel',
    requiredOptions: [],
    metaData: { RechargeType: 'Pinless', Currency: 'USD', Network: 'AllNetworks,Econet,NetOne,Telecel' }
  },
  {
    productId: 200,
    name: 'Airtime ZiG (Universal Pinless)',
    accountTypeId: 1,
    category: 'Airtime',
    currency: 'ZiG',
    network: 'Universal',
    minimumRecharge: 5,
    maxRecharge: 200000.0,
    targetType: 'Mobile Number',
    targetInfo: 'Auto-routes ZiG pinless airtime across Econet, NetOne, and Telecel',
    requiredOptions: [],
    metaData: { RechargeType: 'Pinless', Currency: 'ZiG', Network: 'AllNetworks,Econet,NetOne,Telecel' }
  },

  // ZETDC Prepaid Electricity (Utility Accounts 2 & 4)
  {
    productId: 41,
    name: 'ZETDC USD',
    accountTypeId: 4,
    category: 'Electricity',
    currency: 'USD',
    network: 'ZETDC',
    minimumRecharge: 5.0,
    maxRecharge: 10000.0,
    targetType: 'ZESA Meter Number',
    targetInfo: 'Enter 11-digit ZETDC prepaid meter number',
    requiredOptions: [
      { name: 'NotifyNumber', parameterType: 'string', description: 'Mobile Number to notify of transaction' }
    ],
    metaData: { RechargeType: 'Utility', AccountQuery: 'Can query ZETDC Meter account Details', Currency: 'USD' }
  },
  {
    productId: 24,
    name: 'ZETDC (ZiG)',
    accountTypeId: 2,
    category: 'Electricity',
    currency: 'ZiG',
    network: 'ZETDC',
    minimumRecharge: 50.0,
    maxRecharge: 10000000.0,
    targetType: 'ZESA Meter Number',
    targetInfo: 'Enter 11-digit ZETDC prepaid meter number',
    requiredOptions: [
      { name: 'NotifyNumber', parameterType: 'string', description: 'Mobile Number to notify of transaction' }
    ],
    metaData: { RechargeType: 'Utility', AccountQuery: 'Can query ZETDC Meter account Details', Currency: 'ZiG' }
  },

  // Econet Airtime & Bundles
  {
    productId: 101,
    name: 'Econet USD Airtime',
    accountTypeId: 3,
    category: 'Airtime',
    currency: 'USD',
    network: 'Econet',
    networkPrefix: '77,78',
    minimumRecharge: 0.1,
    maxRecharge: 300.0,
    targetType: 'Econet Mobile Number',
    targetInfo: 'Mobile number starting with 077 or 078',
    requiredOptions: [],
    metaData: { RechargeType: 'Pinless', Currency: 'USD', StockQuery: 'Can query available data bundles' }
  },
  {
    productId: 111,
    name: 'Econet USD Data&Bundles',
    accountTypeId: 3,
    category: 'Data & Bundles',
    currency: 'USD',
    network: 'Econet',
    networkPrefix: '77,78',
    minimumRecharge: 0.5,
    maxRecharge: 100.0,
    targetType: 'Econet Mobile Number',
    targetInfo: 'WhatsApp, Daily, Weekly, Monthly and Private WiFi bundles',
    requiredOptions: [
      { name: 'ProductCode', parameterType: 'string', description: 'ProductCode for the bundle to recharge' }
    ],
    metaData: { RechargeType: 'Data', StockQuery: 'Can query available data bundles', Currency: 'USD' }
  },
  {
    productId: 7,
    name: 'Econet ZiG Airtime',
    accountTypeId: 1,
    category: 'Airtime',
    currency: 'ZiG',
    network: 'Econet',
    networkPrefix: '77,78',
    minimumRecharge: 5,
    maxRecharge: 200000.0,
    targetType: 'Econet Mobile Number',
    targetInfo: 'Mobile number starting with 077 or 078',
    requiredOptions: [],
    metaData: { RechargeType: 'Pinless', Currency: 'ZiG' }
  },
  {
    productId: 16,
    name: 'Econet Data (ZiG)',
    accountTypeId: 1,
    category: 'Data & Bundles',
    currency: 'ZiG',
    network: 'Econet',
    networkPrefix: '77,78',
    minimumRecharge: 5.0,
    maxRecharge: 200000.0,
    targetType: 'Econet Mobile Number',
    targetInfo: 'Econet ZiG data bundles via ProductCode',
    requiredOptions: [
      { name: 'ProductCode', parameterType: 'string', description: 'ProductCode for the bundle to recharge' }
    ],
    metaData: { RechargeType: 'Data', StockQuery: 'Can query available data bundles', Currency: 'ZiG' }
  },

  // NetOne & Telecel Airtime + PIN Voucher
  {
    productId: 102,
    name: 'NetOne USD Airtime',
    accountTypeId: 3,
    category: 'Airtime',
    currency: 'USD',
    network: 'NetOne',
    networkPrefix: '71',
    minimumRecharge: 0.5,
    maxRecharge: 300.0,
    targetType: 'NetOne Mobile Number',
    targetInfo: 'Mobile number starting with 071',
    requiredOptions: [],
    metaData: { RechargeType: 'Partial Pinless', StockQuery: 'Can query available denominations', Currency: 'USD' }
  },
  {
    productId: 35,
    name: 'NetOne USD PIN / EVD Voucher',
    accountTypeId: 3,
    category: 'PIN Voucher',
    currency: 'USD',
    network: 'NetOne',
    networkPrefix: '71',
    minimumRecharge: 0.5,
    maxRecharge: 300.0,
    targetType: 'NetOne Mobile Number',
    targetInfo: 'Generates a scratch-card style recharge PIN stored in Vault',
    requiredOptions: [
      { name: 'ProductCode', parameterType: 'string', description: 'ProductCode for the PIN denomination' }
    ],
    metaData: { RechargeType: 'PIN', StockQuery: 'Can query available denominations', Currency: 'USD' }
  },
  {
    productId: 103,
    name: 'Telecel USD Airtime',
    accountTypeId: 3,
    category: 'Airtime',
    currency: 'USD',
    network: 'Telecel',
    networkPrefix: '73',
    minimumRecharge: 0.1,
    maxRecharge: 300.0,
    targetType: 'Telecel Mobile Number',
    targetInfo: 'Mobile number starting with 073',
    requiredOptions: [],
    metaData: { RechargeType: 'Pinless', Currency: 'USD' }
  },
  {
    productId: 6,
    name: 'Telecel ZiG Airtime',
    accountTypeId: 1,
    category: 'Airtime',
    currency: 'ZiG',
    network: 'Telecel',
    networkPrefix: '73',
    minimumRecharge: 5,
    maxRecharge: 200000.0,
    targetType: 'Telecel Mobile Number',
    targetInfo: 'Mobile number starting with 073',
    requiredOptions: [],
    metaData: { RechargeType: 'Pinless', Currency: 'ZiG' }
  },

  // TelOne Fixed Network (ZiG & USD)
  {
    productId: 31,
    name: 'TelOne Broadband (ZiG)',
    accountTypeId: 1,
    category: 'Broadband',
    currency: 'ZiG',
    network: 'TelOne',
    minimumRecharge: 10.0,
    maxRecharge: 200000.0,
    targetType: 'TelOne Account / Landline',
    targetInfo: 'TelOne account number or fixed landline (e.g., 0242700123)',
    requiredOptions: [
      { name: 'ProductCode', parameterType: 'int', description: 'ProductCode of the TelOne bundle to recharge' },
      { name: 'NotifyNumber', parameterType: 'string', description: 'Mobile Number to notify of transaction' }
    ],
    metaData: { RechargeType: 'Data', StockQuery: 'Can query available data bundles', AccountQuery: 'Can query Telone Account Details', Currency: 'ZiG' }
  },
  {
    productId: 30,
    name: 'TelOne Voice (ZiG)',
    accountTypeId: 1,
    category: 'Broadband',
    currency: 'ZiG',
    network: 'TelOne',
    minimumRecharge: 5.0,
    maxRecharge: 100000.0,
    targetType: 'TelOne Fixed Line',
    targetInfo: 'TelOne landline or VoIP number',
    requiredOptions: [
      { name: 'ProductCode', parameterType: 'int', description: 'ProductCode of the TelOne Voice bundle' },
      { name: 'NotifyNumber', parameterType: 'string', description: 'Mobile Number to notify' }
    ],
    metaData: { RechargeType: 'Data', StockQuery: 'Can query available data bundles', AccountQuery: 'Can query Telone Account Details', Currency: 'ZiG' }
  },
  {
    productId: 40,
    name: 'TelOne USD (Broadband / Voice / LTE)',
    accountTypeId: 3,
    category: 'Broadband',
    currency: 'USD',
    network: 'TelOne',
    minimumRecharge: 5.0,
    maxRecharge: 500.0,
    targetType: 'TelOne Account / Landline',
    targetInfo: 'TelOne account number or fixed landline (e.g., 0242700123)',
    requiredOptions: [
      { name: 'ProductCode', parameterType: 'int', description: 'ProductCode of the TelOne USD bundle to recharge' }
    ],
    metaData: { RechargeType: 'Data', StockQuery: 'Can query available data bundles', AccountQuery: 'Can query Telone Account Details', Currency: 'USD' }
  },

  // Nyaradzo Funeral Services Policy Payments
  {
    productId: 15,
    name: 'Nyaradzo Funeral Policy',
    accountTypeId: 2,
    category: 'Insurance',
    currency: 'ZiG',
    network: 'Nyaradzo',
    minimumRecharge: 10.0,
    maxRecharge: 10000000.0,
    targetType: 'Nyaradzo Policy Number',
    targetInfo: 'Enter Nyaradzo policy number (e.g., NYR-884920)',
    requiredOptions: [
      { name: 'NotifyNumber', parameterType: 'string', description: 'Mobile Number to notify of transaction' }
    ],
    metaData: { RechargeType: 'Utility', AccountQuery: 'Can query Nyaradzo account details', Currency: 'ZiG' }
  }
];

function variant(productId: number, baseId: number, overrides: Partial<Product>): Product {
  const base = BASE_PRODUCTS.find((product) => product.productId === baseId)!;
  return { ...base, ...overrides, productId };
}

export const PRODUCTS: Product[] = [
  ...BASE_PRODUCTS,
  variant(8, 102, { name: 'NetOne ZiG Airtime', currency: 'ZiG', accountTypeId: 1, minimumRecharge: 5, maxRecharge: 200_000, metaData: { Currency: 'ZiG', RechargeType: 'Pinless' } }),
  variant(32, 31, { name: 'TelOne Blaze LTE (ZiG)', targetType: 'TelOne LTE Number' }),
  variant(33, 30, { name: 'TelOne VoIP (ZiG)', targetType: 'TelOne VoIP Number' }),
  variant(42, 15, { name: 'Nyaradzo Funeral Policy (USD)', currency: 'USD', accountTypeId: 4, minimumRecharge: 2, maxRecharge: 5_000, metaData: { Currency: 'USD', RechargeType: 'Utility', AccountQuery: 'Can query Nyaradzo account details' } }),
  variant(47, 111, { name: 'Econet SmartBiz USD', targetType: 'Econet SmartBiz Line', minimumRecharge: 5, maxRecharge: 250 })
];

export function fallbackProductId(productId: number): number {
  return productId === 110 ? 200 : productId;
}

export const FALLBACK_CUSTOMERS: Record<string, CustomerVerification> = {
  // Demo ZESA Meters
  '04192837461': {
    productId: 41,
    accountNumber: '04192837461',
    customerName: 'Brian Lupao',
    address: 'Stand 448, Fairview Crescent, Mutare',
    meterType: 'Conlog In-Home Prepayment (Single Phase)',
    isValid: true
  },
  '37194820194': {
    productId: 41,
    accountNumber: '37194820194',
    customerName: 'Africa University ICT Lab 3',
    address: 'Old Mutare Mission, Fairview Rd, Mutare',
    meterType: 'Hexing Three Phase Commercial',
    isValid: true
  },
  '07123456789': {
    productId: 41,
    accountNumber: '07123456789',
    customerName: 'Tendai Mashingaidze',
    address: '14 Harare Drive, Borrowdale, Harare',
    meterType: 'Actaris Single Phase Prepayment',
    isValid: true
  },
  // Demo TelOne Account
  '0242700123': {
    productId: 40,
    accountNumber: '0242700123',
    customerName: 'Brian Lupao (TelOne Home)',
    address: 'Mutare Fixed Broadband Exchange',
    balance: 15.0,
    currency: 'USD',
    isValid: true
  },
  // Demo Nyaradzo Policy
  'NYR-884920': {
    productId: 15,
    accountNumber: 'NYR-884920',
    customerName: 'Lupao Family Assurance Plan',
    address: 'Sahwira Care Cover - Active',
    balance: 250.0,
    currency: 'ZiG',
    isValid: true
  }
};

export const DATA_BUNDLES = [
  { code: 'W01', name: 'WhatsApp Daily 100MB', price: 0.5, validity: '24 Hours' },
  { code: 'W07', name: 'WhatsApp Weekly 500MB', price: 1.5, validity: '7 Days' },
  { code: 'W30', name: 'WhatsApp Monthly 1.5GB', price: 3.5, validity: '30 Days' },
  { code: 'D01', name: 'SmartData Daily 1.25GB', price: 2.0, validity: '24 Hours' },
  { code: 'D07', name: 'SmartData Weekly 5GB', price: 7.0, validity: '7 Days' },
  { code: 'D30', name: 'SmartData Monthly 25GB', price: 25.0, validity: '30 Days' },
  { code: 'PG01', name: 'Private WiFi 50GB', price: 38.0, validity: '30 Days' }
];

export const PRODUCT_STOCK_CATALOG: Record<number, StockItem[]> = {
  111: [
    { productId: 111, productCode: 'W01', name: 'WhatsApp Daily 100MB', description: '24 Hours Unlimited Chat', amount: 0.5, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'W07', name: 'WhatsApp Weekly 500MB', description: '7 Days Social Pack', amount: 1.5, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'W30', name: 'WhatsApp Monthly 1.5GB', description: '30 Days Social Pack', amount: 3.5, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'D01', name: 'SmartData Daily 1.25GB', description: '24 Hours High-Speed LTE', amount: 2.0, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'D07', name: 'SmartData Weekly 5GB', description: '7 Days All-Network Data', amount: 7.0, currency: 'USD', walletTypeId: 3 },
    { productId: 111, productCode: 'D30', name: 'SmartData Monthly 25GB', description: '30 Days Home/Office Data', amount: 25.0, currency: 'USD', walletTypeId: 3 }
  ],
  16: [
    { productId: 16, productCode: 'DDB20', name: 'Daily Data Bundle (20MB)', description: 'Econet ZiG Daily Data', amount: 12.0, currency: 'ZiG', walletTypeId: 1 },
    { productId: 16, productCode: 'DDB50', name: 'Data Daily (50MB)', description: 'Econet ZiG Daily Data', amount: 24.0, currency: 'ZiG', walletTypeId: 1 },
    { productId: 16, productCode: 'WDB500', name: 'Weekly Data Bundle (500MB)', description: 'Econet ZiG 7-Day Data', amount: 95.0, currency: 'ZiG', walletTypeId: 1 }
  ],
  35: [
    { productId: 35, productCode: 'NET-PIN-1', name: 'NetOne $1 USD PIN Voucher', description: 'Direct 16-digit recharge PIN', amount: 1.0, currency: 'USD', walletTypeId: 3 },
    { productId: 35, productCode: 'NET-PIN-2', name: 'NetOne $2 USD PIN Voucher', description: 'Direct 16-digit recharge PIN', amount: 2.0, currency: 'USD', walletTypeId: 3 },
    { productId: 35, productCode: 'NET-PIN-5', name: 'NetOne $5 USD PIN Voucher', description: 'Direct 16-digit recharge PIN', amount: 5.0, currency: 'USD', walletTypeId: 3 }
  ],
  40: [
    { productId: 40, productCode: '101', name: 'TelOne Home Basic 50GB', description: 'Monthly ADSL/Fiber Home Package', amount: 15.0, currency: 'USD', walletTypeId: 3 },
    { productId: 40, productCode: '102', name: 'TelOne Home Boost 120GB', description: 'Monthly Unlimited Speed Cap 120GB', amount: 30.0, currency: 'USD', walletTypeId: 3 },
    { productId: 40, productCode: '103', name: 'TelOne Blaze LTE 60GB', description: 'Wireless 4G LTE Data Bundle', amount: 25.0, currency: 'USD', walletTypeId: 3 }
  ],
  31: [
    { productId: 31, productCode: '201', name: 'TelOne ZiG Home 40GB', description: 'ZiG Monthly Broadband Bundle', amount: 450.0, currency: 'ZiG', walletTypeId: 1 },
    { productId: 31, productCode: '202', name: 'TelOne ZiG Fiber 100GB', description: 'ZiG High-Speed Fiber Bundle', amount: 950.0, currency: 'ZiG', walletTypeId: 1 }
  ],
  47: [
    { productId: 47, productCode: 'SMARTBIZ-DEMO', name: 'SmartBiz Demo Package', description: 'Offline demonstration package', amount: 10, currency: 'USD', walletTypeId: 3 }
  ],
  32: [
    { productId: 32, productCode: 'BLAZE-DEMO', name: 'Blaze LTE Demo Package', description: 'Offline demonstration package', amount: 450, currency: 'ZiG', walletTypeId: 1 }
  ],
  33: [
    { productId: 33, productCode: 'VOIP-DEMO', name: 'VoIP Demo Package', description: 'Offline demonstration package', amount: 120, currency: 'ZiG', walletTypeId: 1 }
  ],
  30: [
    { productId: 30, productCode: '301', name: 'TelOne Landline Voice 120 Mins', description: 'On-net Fixed Line Voice Pack', amount: 120.0, currency: 'ZiG', walletTypeId: 1 }
  ]
};

// Generates realistic 16-digit recharge voucher PIN (e.g. 8834-2190-5512-0943)
export function generateVoucherPin(): string {
  const blocks: string[] = [];
  for (let i = 0; i < 4; i++) {
    const block = Math.floor(1000 + Math.random() * 9000).toString();
    blocks.push(block);
  }
  return blocks.join('-');
}

// Generate realistic 20-digit token formatted in groups of 4
export function generateZesaToken(): string {
  const parts: string[] = [];
  for (let i = 0; i < 5; i++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    parts.push(num.toString());
  }
  return parts.join('-');
}
