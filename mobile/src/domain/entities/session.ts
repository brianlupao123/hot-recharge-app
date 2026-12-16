export type AccountCategory = 'Individuals' | 'Retail' | 'Corporates' | 'API Users';
export type SessionMode = 'authenticated' | 'preview' | 'offline_local';

export interface UserSession {
  id: string;
  name: string;
  phone: string;
  email: string;
  walletBalanceUsd: number;
  walletBalanceZig: number;
  fullName?: string;
  phoneNumber?: string;
  createdAt?: string;
  token?: string;
  accountType?: AccountCategory;
}

export interface RegistrationDetails {
  accountType?: string;
  nationalId?: string;
  referredBy?: string;
  termsAccepted?: boolean;
  captchaAnswer?: string;
}

export interface Session {
  user: UserSession | null;
  token: string | null;
  pinVerified: boolean;
  signedOut: boolean;
  mode?: SessionMode;
  tokenExpired?: boolean;
}
