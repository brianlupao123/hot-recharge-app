/**
 * Built-in user manual. Static English text that ships inside the app, so it works with no data.
 * Pure module: no React, no React Native, no network.
 */

export interface ManualQuickGuide {
  key: string;
  title: string;
  icon: 'zap' | 'phone' | 'globe' | 'wifi';
  steps: string[];
}

export const QUICK_GUIDES: ManualQuickGuide[] = [
  {
    key: 'zesa',
    title: 'Buy ZESA electricity',
    icon: 'zap',
    steps: [
      'Open ZESA and type the 11-digit meter number.',
      'Tap Check meter. Make sure the name and address are right before you pay.',
      'Enter the amount. The estimate shows how many units you will get.',
      'Confirm the details, then approve the payment on your phone.',
      'Your 20-digit token is saved in Vault. Copy it or share it from there.'
    ]
  },
  {
    key: 'airtime',
    title: 'Buy airtime',
    icon: 'phone',
    steps: [
      'Open Airtime and choose Econet, NetOne or Telecel.',
      'Type the phone number that should get the airtime.',
      'Enter the amount, or choose a PIN voucher value if you want a voucher.',
      'Confirm the details and approve the payment.'
    ]
  },
  {
    key: 'bundles',
    title: 'Buy a data bundle',
    icon: 'globe',
    steps: [
      'Open Airtime and switch to Bundles.',
      'Choose the network, then pick a bundle from the list.',
      'Type the phone number that should get the bundle.',
      'Confirm the details and approve the payment.'
    ]
  },
  {
    key: 'utilities',
    title: 'Pay TelOne or Nyaradzo',
    icon: 'wifi',
    steps: [
      'Open More, then TelOne and Nyaradzo.',
      'Choose TelOne or Nyaradzo and type the account or policy number.',
      'Check the name that comes back, then enter the amount.',
      'Confirm the details and approve the payment.'
    ]
  }
];

export interface ManualGlossaryEntry {
  term: string;
  meaning: string;
}

export const GLOSSARY: ManualGlossaryEntry[] = [
  {
    term: 'Four separate wallets',
    meaning: 'HOT Recharge keeps four balances apart: USD, USD Utility, ZiG and ZiG Utility. Each purchase takes money only from the matching balance. These are also called StockAccounts.'
  },
  {
    term: '0% VAT Utility',
    meaning: 'The two Utility balances are used for electricity and other utility bills, which show 0% VAT. Airtime and data come from the standard balances and show 15% VAT.'
  },
  {
    term: 'Lifeline Tier 1 (50 kWh)',
    meaning: 'The first band of electricity is subsidised, up to 50 kWh. The ZESA screen shows an estimate of how much you save by buying within it.'
  },
  {
    term: 'Two-stage reservation',
    meaning: 'A purchase happens in two steps. First your order is held and your payment is requested. Then it is completed once the payment is confirmed. If the second step fails, your money is returned.'
  },
  {
    term: 'Waiting offline',
    meaning: 'The order is saved on this phone and has not been sent yet. It goes through on its own when you are back online. You do not need to place it again.'
  },
  {
    term: 'Checking with network \u2014 do not pay again',
    meaning: 'We are confirming the result with the provider. The payment may already have gone through. Wait, then look for your reference in Vault. Paying again could charge you twice.'
  },
  {
    term: 'Reference',
    meaning: 'The code for one order. Quote it to support, or search for it in Vault.'
  }
];

export type ManualRole = 'Individuals' | 'Retail' | 'Corporates' | 'API Users';

export interface ManualRoleGuide {
  role: ManualRole;
  headline: string;
  tips: string[];
}

export const ROLE_GUIDES: ManualRoleGuide[] = [
  {
    role: 'Individuals',
    headline: 'For personal use at home.',
    tips: [
      'Use Home to see your wallet and buy electricity or airtime in a few taps.',
      'Keep your wallet topped up so purchases go through without waiting for a payment prompt.',
      'Your tokens and receipts stay in Vault, even without data.'
    ]
  },
  {
    role: 'Retail',
    headline: 'For shops and small sellers.',
    tips: [
      'Turn on Sunlight appearance in Settings if you work outdoors. It is easier to read in bright light.',
      'Open More, then Reseller POS, to sell airtime from your float and track your commission.',
      'Use Vault to find a customer\u2019s token or receipt quickly.'
    ]
  },
  {
    role: 'Corporates',
    headline: 'For companies and organisations.',
    tips: [
      'Open More, then Multi-meter fleet, to buy electricity for several meters at once.',
      'Open More, then Financial reports, for spending summaries and signed receipts. You can export a CSV file.',
      'Use the Utility balances for electricity so the 0% VAT rule is applied.'
    ]
  },
  {
    role: 'API Users',
    headline: 'For systems that connect to HOT Recharge.',
    tips: [
      'Open More, then All products, to browse every product and see the live options for each.',
      'Each order has a reference. Keep it so you can look the order up if something looks stuck.',
      'The server decides what your account may do. If something is missing, ask support.'
    ]
  }
];
