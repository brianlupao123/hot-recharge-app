import { inPilotWindow } from '../../config/pilot';
import { Money } from '../../domain/value-objects/Money';
import axios, { AxiosInstance } from 'axios';
import { Config, readConfig } from '../../config';
import { createHash } from 'node:crypto';
import { RECHARGE_LIMITS } from '../../config/constants';
import type { IHotV3Gateway } from '../../domain/repositories/IHotV3Gateway';
import { accountCurrency } from '../../domain/tariffs/statutoryTaxPolicy';
import { calculateZesaUnits } from '../../domain/tariffs/zetdcTariffEngine';
import {
  Product,
  StockAccountBalance,
  StockItem,
  CustomerVerification,
  RechargeRequest,
  RechargeResponse
} from '../../domain/entities/hotV3';
import {
  PRODUCTS,
  STOCK_ACCOUNTS_DEFAULT,
  PRODUCT_STOCK_CATALOG,
  FALLBACK_CUSTOMERS,
  fallbackProductId,
  generateZesaToken,
  generateVoucherPin
} from './hotV3FallbackCatalog';

export interface HotV3AuthResponse {
  token: string;
  refreshToken?: string;
  expiresAt?: number;
}

const DEFAULT_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes per HOT Recharge V3 spec

function parseJwtExpiryMs(token: string, now: number): number {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return now + DEFAULT_TOKEN_TTL_MS;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf-8'));
    if (typeof payload.exp === 'number') {
      return payload.exp * 1000;
    }
  } catch {
    // Fallback to 30 minutes when token is opaque or lacks exp
  }
  return now + DEFAULT_TOKEN_TTL_MS;
}

function normalizeProduct(raw: any): Product {
  const meta = raw.metaData || {};
  const providedId = Number(raw.accountTypeId);
  const accountTypeId = [1, 2, 3, 4].includes(providedId)
    ? providedId
    : (meta.Currency === 'USD' || String(raw.name || '').toUpperCase().includes('USD') ? 3 : 1);
  const currency = accountCurrency(accountTypeId);
  const limits = RECHARGE_LIMITS[currency];
  const amountLimit = (value: unknown, fallback: number) => {
    const number = Number(value);
    return Number.isFinite(number) && number > 0 ? number : fallback;
  };
  const networkRaw = String(meta.Network || '').toLowerCase();
  let network: Product['network'] = 'Universal';
  if (networkRaw.includes('allnetworks')) network = 'Universal';
  else if (networkRaw.includes('econet')) network = 'Econet';
  else if (networkRaw.includes('netone')) network = 'NetOne';
  else if (networkRaw.includes('telecel')) network = 'Telecel';
  else if (networkRaw.includes('zesa') || networkRaw.includes('zetdc')) network = 'ZETDC';
  else if (networkRaw.includes('telone')) network = 'TelOne';
  else if (networkRaw.includes('nyaradzo')) network = 'Nyaradzo';

  const typeInfo = String(meta.RechargeTypeInformation || meta.RechargeType || '').toLowerCase();
  let category: Product['category'] = 'Airtime';
  if (typeInfo.includes('pin') && !typeInfo.includes('pinless')) category = 'PIN Voucher';
  else if (network === 'ZETDC') category = 'Electricity';
  else if (network === 'Nyaradzo') category = 'Insurance';
  else if (network === 'TelOne') category = 'Broadband';
  else if (typeInfo.includes('data') || typeInfo.includes('bundle')) category = 'Data & Bundles';

  return {
    productId: Number(raw.productId),
    name: raw.name || `Product ${raw.productId}`,
    accountTypeId: accountTypeId,
    category,
    currency,
    network,
    networkPrefix: meta.NetworkPrefix,
    minimumRecharge: amountLimit(raw.minimumRecharge ?? meta.MinimumRecharge ?? meta.minimumRecharge, limits.minimum),
    maxRecharge: amountLimit(raw.maxRecharge ?? meta.MaxRecharge ?? meta.maxRecharge, limits.maximum),
    targetType: meta.TargetType || 'Account / Mobile Number',
    targetInfo: meta.TargetInfo || 'Enter target account or mobile number',
    requiredOptions: Array.isArray(raw.requiredOptions) ? raw.requiredOptions : [],
    metaData: meta
  };
}

export function completionReference(originalReference: string): string {
  return 'CMP-' + createHash('sha256').update(originalReference).digest('hex').slice(0, 32);
}

export class HotRechargeV3Adapter implements IHotV3Gateway {
  private baseUrl: string;
  private accessCode?: string;
  private password?: string;
  private apiToken?: string;
  private refreshToken?: string;
  private tokenExpiresAt: number = 0;
  private isMockMode: boolean;
  private readonly pilot: Config['pilot'];
  private readonly usesNetwork: boolean;
  private transactionStore: Map<string, RechargeResponse> = new Map();
  private stockAccounts: StockAccountBalance[] = STOCK_ACCOUNTS_DEFAULT.map((s) => ({ ...s }));
  private readonly httpClient: AxiosInstance;
  private refreshInFlight: Promise<string> | null = null;
  private credentialRevision = 0;
  private tokenRevision = 0;
  private readonly catalogCache = new Map<number, { expiresAt: number; value: Product[] }>();
  private readonly stockCache = new Map<number, { expiresAt: number; value: StockItem[] }>();
  private readonly balanceCache = new Map<number, StockAccountBalance[]>();
  private readonly latencySamples: number[] = [];
  private loginCount = 0;
  private refreshCount = 0;
  private lastRefreshAt: string | null = null;
  private cacheHits = 0;
  private readonly maxTransactionCache = 2_000;
  private readonly maxBalanceCache = 64;

  private rememberTransaction(key: string, value: RechargeResponse): void {
    if (this.transactionStore.has(key)) this.transactionStore.delete(key);
    while (this.transactionStore.size >= this.maxTransactionCache) {
      const oldest = this.transactionStore.keys().next().value;
      if (oldest !== undefined) this.transactionStore.delete(oldest);
      else break;
    }
    this.transactionStore.set(key, value);
  }

  private rememberBalance(key: number, value: StockAccountBalance[]): void {
    if (this.balanceCache.has(key)) this.balanceCache.delete(key);
    while (this.balanceCache.size >= this.maxBalanceCache) {
      const oldest = this.balanceCache.keys().next().value;
      if (oldest !== undefined) this.balanceCache.delete(oldest);
      else break;
    }
    this.balanceCache.set(key, value);
  }

  constructor(hot: Config['hot'] = readConfig().hot, transport?: AxiosInstance, private readonly now = Date.now) {
    this.pilot = hot.pilot;
    this.usesNetwork = !transport;
    this.baseUrl = hot.baseUrl;
    this.accessCode = hot.accessCode;
    this.password = hot.password;
    this.apiToken = hot.apiToken;
    if (this.apiToken) this.tokenExpiresAt = parseJwtExpiryMs(this.apiToken, this.now());

    // Default to high-resilience sandbox mode unless live credentials are configured
    this.isMockMode = (!this.accessCode || !this.password) && !this.apiToken;

    this.httpClient = transport ?? axios.create({
      baseURL: this.baseUrl,
      maxRedirects: 0,
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      }
    });
  }

  public getAuthStatus() {
    return {
      mode: this.isMockMode ? 'SANDBOX_FALLBACK' : 'LIVE_HOT_V3',
      hasToken: Boolean(this.apiToken),
      hasRefreshToken: Boolean(this.refreshToken),
      tokenExpiresAt: this.tokenExpiresAt ? new Date(this.tokenExpiresAt).toISOString() : null,
      refreshWindowMinutes: 30
    };
  }

  /**
   * Configures live credentials at runtime (e.g. from /register or /login session)
   */
  public setLiveCredentials(accessCode: string, password: string) {
    this.credentialRevision++;
    this.refreshInFlight = null;
    this.catalogCache.clear();
    this.stockCache.clear();
    this.balanceCache.clear();
    this.transactionStore.clear();
    this.accessCode = accessCode.trim();
    this.password = password;
    this.apiToken = undefined;
    this.refreshToken = undefined;
    this.tokenExpiresAt = 0;
    this.isMockMode = !(this.accessCode && this.password);
  }

  getTelemetry() {
    const sorted = [...this.latencySamples].sort((a, b) => a - b);
    const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1] ?? null;
    return {
      loginCount: this.loginCount, refreshCount: this.refreshCount, lastRefreshAt: this.lastRefreshAt,
      cacheHits: this.cacheHits, sampleCount: sorted.length, p50Ms: percentile(0.5), p95Ms: percentile(0.95)
    };
  }

  private async measure<T>(operation: () => Promise<T>): Promise<T> {
    const started = performance.now();
    try {
      return await operation();
    } finally {
      if (this.latencySamples.length === 200) this.latencySamples.shift();
      this.latencySamples.push(Math.round(performance.now() - started));
    }
  }

  public refreshAccessToken(): Promise<string | undefined> {
    return this.getBearerToken(true);
  }

  public async getBearerToken(forceRefresh = false): Promise<string | undefined> {
    if (this.isMockMode) return undefined;
    if (this.apiToken && !this.accessCode && !this.refreshToken) return this.apiToken;
    if (!forceRefresh && this.apiToken && this.tokenExpiresAt > this.now() + 60_000) return this.apiToken;
    if (this.refreshInFlight) return this.refreshInFlight;

    const credentialRevision = this.credentialRevision;
    const run = this.authenticateUpstream(credentialRevision);
    this.refreshInFlight = run;
    try {
      return await run;
    } finally {
      if (this.refreshInFlight === run) this.refreshInFlight = null;
    }
  }

  private async authenticateUpstream(credentialRevision: number): Promise<string> {
    let data: HotV3AuthResponse | undefined;
    let usedRefresh = false;
    if (this.apiToken && this.refreshToken) {
      this.refreshCount++;
      this.lastRefreshAt = new Date(this.now()).toISOString();
      try {
        const response = await this.measure(() => this.httpClient.post('identity/refresh', {
          token: this.apiToken, refreshToken: this.refreshToken
        }));
        data = response.data;
        usedRefresh = Boolean(data?.token);
      } catch (error: any) {
        if (![400, 401, 403].includes(error?.response?.status)) throw error;
      }
    }
    if (credentialRevision !== this.credentialRevision) throw new Error('HOT V3 credentials changed during authentication.');
    if (!data?.token && this.accessCode && this.password) {
      this.loginCount++;
      const response = await this.measure(() => this.httpClient.post('identity/login', {
        AccessCode: this.accessCode, Password: this.password
      }));
      data = response.data;
    }
    if (!data?.token || credentialRevision !== this.credentialRevision) throw new Error('HOT V3 authentication unavailable.');
    this.apiToken = data.token;
    this.refreshToken = data.refreshToken ?? (usedRefresh ? this.refreshToken : undefined);
    this.tokenExpiresAt = parseJwtExpiryMs(data.token, this.now());
    this.tokenRevision++;
    return data.token;
  }

  private async withBearerRetry<T>(exec: (token?: string) => Promise<T>): Promise<T> {
    const token = await this.getBearerToken();
    const revision = this.tokenRevision;
    try {
      return await this.measure(() => exec(token));
    } catch (error: any) {
      if (error?.response?.status !== 401 || this.isMockMode) throw error;
      const refreshed = token !== this.apiToken || revision !== this.tokenRevision ? this.apiToken : await this.getBearerToken(true);
      if (!refreshed || (refreshed === token && revision === this.tokenRevision)) throw error;
      return this.measure(() => exec(refreshed));
    }
  }

  private cached<T>(cache: Map<number, { expiresAt: number; value: T }>, key: number, force: boolean): T | undefined {
    const cached = cache.get(key);
    if (!force && cached && cached.expiresAt > this.now()) {
      this.cacheHits++;
      return cached.value;
    }
  }

  private remember<T>(cache: Map<number, { expiresAt: number; value: T }>, key: number, value: T, ttl: number): T {
    if (cache.size >= 256 && !cache.has(key)) cache.delete(cache.keys().next().value!);
    cache.set(key, { value, expiresAt: this.now() + ttl });
    return value;
  }

  /**
   * Fetches all 4 regulatory StockAccounts:
   * 1: ZiG, 2: ZiG Utility (0% VAT/IMTT), 3: USD, 4: USD Utility (0% VAT/IMTT)
   * Calls GET /account/balance/{AccountTypeId}
   */
  public async getStockAccounts(accountTypeId?: number): Promise<StockAccountBalance[]> {
    if (!this.isMockMode) {
      try {
        const path = accountTypeId ? `account/balance/${accountTypeId}` : 'account/balance/0';
        const response = await this.withBearerRetry((token) =>
          this.httpClient.get(path, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined
          })
        );

        const rawList = Array.isArray(response.data) ? response.data : response.data ? [response.data] : [];
        if (rawList.length > 0) {
          const accounts: StockAccountBalance[] = rawList.map((item: any) => {
            const id = Number(item.accountTypeId);
            const isUtility = id === 2 || id === 4 || String(item.name || '').toLowerCase().includes('utility') || String(item.name || '').toLowerCase().includes('non-vat');
            const currency: 'USD' | 'ZiG' = id === 3 || id === 4 || String(item.name || '').toUpperCase().includes('USD') ? 'USD' : 'ZiG';
            return {
              accountTypeId: id,
              name: item.name || STOCK_ACCOUNTS_DEFAULT.find((s) => s.accountTypeId === id)?.name || `Account ${id}`,
              balance: Number(item.balance ?? 0),
              currency,
              isUtility,
              taxRule: isUtility
                ? '0% VAT / IMTT Utility Wallet'
                : 'Standard 15% VAT / Airtime & Bundles'
            };
          });
          this.rememberBalance(accountTypeId || 0, accounts);
          return accounts;
        }
      } catch {
        // Keep the last genuine balance when the upstream service is unavailable.
      }
      if (accountTypeId) return this.balanceCache.get(accountTypeId)
        ?? this.balanceCache.get(0)?.filter(account => account.accountTypeId === accountTypeId) ?? [];
      return this.balanceCache.get(0) ?? [];
    }

    if (accountTypeId) {
      return this.stockAccounts.filter((acc) => acc.accountTypeId === accountTypeId);
    }
    return this.stockAccounts;
  }

  /**
   * Fetches dynamic available products catalog via GET /products/{ProductId} (0 = all products)
   */
  public async getProducts(productId?: number, forceRefresh = false): Promise<Product[]> {
    if (!this.isMockMode) {
      const key = productId ?? 0;
      const full = this.cached(this.catalogCache, 0, forceRefresh);
      if (full) return key ? full.filter(product => product.productId === key) : full;
      const cached = this.cached(this.catalogCache, key, forceRefresh);
      if (cached) return cached;
      try {
        const path = `products/${productId ?? 0}`;
        const response = await this.withBearerRetry((token) =>
          this.httpClient.get(path, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined
          })
        );
        if (response.data?.products && Array.isArray(response.data.products)) {
          const normalized = response.data.products.map(normalizeProduct);
          const products = productId ? normalized.filter((p: Product) => p.productId === productId) : normalized;
          return this.remember(this.catalogCache, key, products, 5 * 60_000);
        }
      } catch {
        if (this.pilot) return [];
        const previous = this.catalogCache.get(key)?.value;
        if (previous) return previous;
      }
      if (this.pilot) return [];
    }
    if (productId) {
      return PRODUCTS.filter((p) => p.productId === fallbackProductId(productId));
    }
    return PRODUCTS;
  }

  /**
   * Fetches dynamic bundles/denominations/EVD stock via GET /query/stock/{ProductId}
   */
  public async getProductStock(productId: number, forceRefresh = false): Promise<StockItem[]> {
    if (!this.isMockMode) {
      const cached = this.cached(this.stockCache, productId, forceRefresh);
      if (cached) return cached;
      try {
        const response = await this.withBearerRetry((token) =>
          this.httpClient.get(`query/stock/${productId}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined
          })
        );
        if (response.data?.stock && Array.isArray(response.data.stock)) {
          const stock: StockItem[] = response.data.stock.map((item: any) => ({
            productId: Number(item.productId || productId),
            name: item.name,
            productCode: String(item.productCode),
            description: item.description || item.name,
            amount: Number(item.amount ?? item.value ?? 0),
            currency: item.currency === 'USD' ? 'USD' : 'ZiG',
            walletTypeId: Number(item.walletTypeId || 1)
          }));
          return this.remember(this.stockCache, productId, stock, 2 * 60_000);
        }
      } catch {
        if (this.pilot) return [];
        const previous = this.stockCache.get(productId)?.value;
        if (previous) return previous;
      }
      if (this.pilot) return [];
    }

    return PRODUCT_STOCK_CATALOG[productId] || [];
  }

  /**
   * Verifies meter number, TelOne account, Nyaradzo policy, or MNO subscriber
   * Calls GET /query/customer/{ProductId}/{AccountNumber}
   */
  public async verifyCustomer(productId: number, accountNumber: string): Promise<CustomerVerification> {
    const cleanAccount = accountNumber.replace(/\s+/g, '');

    if (!this.isMockMode) {
      try {
        const response = await this.withBearerRetry((token) =>
          this.httpClient.get(`query/customer/${productId}/${encodeURIComponent(cleanAccount)}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined
          })
        );
        if (response.data) {
          const details = response.data.details || {};
          const explicitValid = response.data.isValid ?? response.data.IsValid;
          if (explicitValid === false) {
            return {
              productId,
              accountNumber: cleanAccount,
              customerName: response.data.message || response.data.Message || 'Unverified recipient account',
              isValid: false
            };
          }
          return {
            productId,
            accountNumber: cleanAccount,
            customerName:
              details.AccountName ||
              response.data.CustomerName ||
              response.data.customerName ||
              `Verified Account (${response.data.enduser || cleanAccount})`,
            address: details.Address || response.data.Address || response.data.address,
            balance: details.CurrentBalance ? parseFloat(details.CurrentBalance) : undefined,
            currency: details.Currency,
            isValid: true
          };
        }
        return {
          productId,
          accountNumber: cleanAccount,
          customerName: 'Unverified recipient account',
          isValid: false
        };
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 400 || status === 404 || status === 422) {
          return {
            productId,
            accountNumber: cleanAccount,
            customerName:
              err?.response?.data?.message ||
              err?.response?.data?.title ||
              'Account or meter not found on provider directory',
            isValid: false
          };
        }
        const unavailableErr: any = new Error(
          'Live customer verification service is temporarily unavailable. Payment is blocked until the recipient can be verified.'
        );
        unavailableErr.status = 503;
        throw unavailableErr;
      }
    }

    if (FALLBACK_CUSTOMERS[cleanAccount]) {
      return { ...FALLBACK_CUSTOMERS[cleanAccount], productId };
    }

    // ZETDC Meters (41 USD, 24 ZiG)
    if (productId === 41 || productId === 24) {
      if (cleanAccount.length >= 10 && cleanAccount.length <= 13 && /^\d+$/.test(cleanAccount)) {
        return {
          productId,
          accountNumber: cleanAccount,
          customerName: `Customer Meter #${cleanAccount.slice(-4)}`,
          address: 'Fairview Commercial Zone, Mutare',
          meterType: 'ZETDC Split Audio/Keypad Prepayment',
          isValid: true
        };
      }
      return {
        productId,
        accountNumber: cleanAccount,
        customerName: 'Invalid ZESA Meter Number',
        isValid: false
      };
    }

    // Nyaradzo Policy (15)
    if (productId === 15 || productId === 42) {
      if (cleanAccount.length >= 5) {
        return {
          productId,
          accountNumber: cleanAccount,
          customerName: `Policy Holder (${cleanAccount})`,
          address: 'Nyaradzo Life Assurance Active Policy',
          balance: 150.0,
          currency: productId === 42 ? 'USD' : 'ZiG',
          isValid: true
        };
      }
      return { productId, accountNumber: cleanAccount, customerName: 'Invalid Policy Number', isValid: false };
    }

    // TelOne Fixed / Broadband (30, 31, 32, 33, 40)
    if ([30, 31, 32, 33, 40].includes(productId)) {
      if (cleanAccount.length >= 6) {
        return {
          productId,
          accountNumber: cleanAccount,
          customerName: `TelOne Subscriber (${cleanAccount})`,
          address: 'TelOne Fixed / Fiber Exchange',
          isValid: true
        };
      }
      return { productId, accountNumber: cleanAccount, customerName: 'Invalid TelOne Account', isValid: false };
    }

    return {
      productId,
      accountNumber: cleanAccount,
      customerName: `Subscriber (${cleanAccount})`,
      isValid: true
    };
  }

  /**
   * Executes a direct or reserved recharge via POST /products/recharge
   */
  public async recharge(req: RechargeRequest): Promise<RechargeResponse> {
    if (!this.isMockMode && this.usesNetwork && (!this.pilot || !inPilotWindow(this.pilot) ||
        !this.pilot.productIds.includes(req.productId) || !this.pilot.targets.includes(req.target) ||
        this.pilot.currency !== req.currency || !req.agentReference || req.rechargeOptions?.makeReservation ||
        Money.recharge(req.amount, req.currency).cents > this.pilot.perOrderCents)) {
      throw new Error('Network recharge outside the approved pilot.');
    }
    const reference = `HOT-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;

    if (!this.isMockMode) {
      try {
        const payload: any = {
          AgentReference: req.agentReference,
          ProductId: req.productId,
          Target: req.target,
          Amount: req.amount
        };

        if (req.customerSMS) {
          payload.CustomerSMS = req.customerSMS;
        }

        const options: Array<{ Name: string; ParameterType: string; Value: string }> = [];
        const bundleCode = req.productCode || req.rechargeOptions?.productCode;
        if (bundleCode) {
          options.push({
            Name: 'ProductCode',
            ParameterType: 'string',
            Value: String(bundleCode)
          });
        }

        const notifyNum = req.notifyNumber || req.rechargeOptions?.notifyNumber;
        if (notifyNum) {
          options.push({
            Name: 'NotifyNumber',
            ParameterType: 'string',
            Value: String(notifyNum)
          });
        }

        if (req.rechargeOptions?.makeReservation) {
          options.push({
            Name: 'MakeReservation',
            ParameterType: 'bool',
            Value: 'true'
          });
        }

        if (req.rechargeOptions?.sendReservationSMSToCustomer) {
          options.push({
            Name: 'SendReservationSMSToCustomer',
            ParameterType: 'bool',
            Value: 'true'
          });
        }

        if (options.length > 0) {
          payload.RechargeOptions = options;
        }

        const response = await this.withBearerRetry((token) =>
          this.httpClient.post('products/recharge', payload, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined
          })
        );

        if (typeof response.data?.successful === 'boolean') {
          const data = response.data;
          const rData = data.rechargeData || {};
          const succeeded = data.successful !== false;
          const status: RechargeResponse['status'] = req.rechargeOptions?.makeReservation && succeeded
            ? 'RESERVED'
            : succeeded
            ? 'SUCCESS'
            : 'FAILED';

          const mapped: RechargeResponse = {
            reference: data.rechargeId ? `HOT-${data.rechargeId}` : reference,
            rechargeId: data.rechargeId,
            agentReference: req.agentReference,
            status,
            message: data.message || (succeeded ? 'Recharge completed successfully via Hot Recharge V3 API' : 'Recharge failed'),
            amount: Number(data.amount ?? req.amount),
            discount: Number(data.discount ?? 0),
            currency: req.currency,
            target: req.target,
            timestamp: new Date().toISOString(),
            token: rData.Token || rData.token,
            pin: rData.PIN || rData.Pin || rData.VoucherPin || rData.pin,
            pinSerial: rData.Serial || rData.SerialNumber,
            kwh: rData.Kwh ? parseFloat(rData.Kwh) : rData.Units ? parseFloat(rData.Units) : undefined,
            units: rData.Units || rData.Kwh,
            receiptNumber: rData.ReceiptNumber || (data.rechargeId ? `REC-${data.rechargeId}` : undefined),
            customerName: rData.AccountName || rData.CustomerName,
            initialBalance: rData.InitialBalance ? parseFloat(rData.InitialBalance) : undefined,
            finalBalance: rData.FinalBalance ? parseFloat(rData.FinalBalance) : undefined,
            stockAccount: data.balance,
            rechargeData: rData
          };

          this.rememberTransaction(req.agentReference, mapped);
          return mapped;
        }
      } catch (error: any) {
        if ([400, 401, 403, 422].includes(error?.response?.status)) {
          const failed: RechargeResponse = {
            reference, agentReference: req.agentReference, status: 'FAILED',
            message: 'HOT V3 rejected the recharge request.',
            amount: req.amount, currency: req.currency, target: req.target, timestamp: new Date(this.now()).toISOString()
          };
          this.rememberTransaction(req.agentReference, failed);
          return failed;
        }
      }
      const pending: RechargeResponse = {
        reference, agentReference: req.agentReference, status: 'PENDING',
        message: 'Awaiting confirmation from HOT V3.',
        amount: req.amount, currency: req.currency, target: req.target, timestamp: new Date(this.now()).toISOString()
      };
      this.rememberTransaction(req.agentReference, pending);
      for (let attempt = 0; attempt < 2; attempt++) {
        if (attempt) await new Promise(resolve => setTimeout(resolve, 150));
        const recovered = await this.checkTransaction(req.agentReference);
        if (recovered && recovered.status !== 'PENDING') {
          this.rememberTransaction(req.agentReference, recovered);
          return recovered;
        }
      }
      return pending;
    }

    // Simulated carrier failure trigger for QA testing failed transaction queries (e.g. target ending in 0000)
    if (req.target.endsWith('0000')) {
      const failedResult: RechargeResponse = {
        reference,
        agentReference: req.agentReference,
        status: 'FAILED',
        message: 'Mobile Number not a prepaid subscriber or insufficient destination account state.',
        amount: req.amount,
        currency: req.currency,
        target: req.target,
        timestamp: new Date().toISOString()
      };
      this.rememberTransaction(req.agentReference, failedResult);
      return failedResult;
    }

    // High-Fidelity Sandbox Response
    const productDef = PRODUCTS.find((p) => p.productId === fallbackProductId(req.productId));
    const isZesa = req.productId === 41 || req.productId === 24;
    const isPinVoucher = req.productId === 35 || productDef?.category === 'PIN Voucher';
    const isNyaradzo = req.productId === 15 || req.productId === 42;
    const isTelOne = [30, 31, 32, 33, 40].includes(req.productId);

    let token: string | undefined;
    let pin: string | undefined;
    let pinSerial: string | undefined;
    let kwh: number | undefined;
    let unitsDescription: string | undefined;

    if (isZesa) {
      token = generateZesaToken();
      const calc = calculateZesaUnits(req.amount);
      kwh = calc.kwh;
      unitsDescription = calc.breakdown;
    } else if (isPinVoucher) {
      pin = generateVoucherPin();
      pinSerial = `SN-${Date.now().toString().slice(-8)}`;
    }

    const customer = await this.verifyCustomer(req.productId, req.target);

    // Update simulated StockAccount balance unless reserving
    const accountTypeId = productDef?.accountTypeId || (isZesa || isNyaradzo ? (req.currency === 'USD' ? 4 : 2) : (req.currency === 'USD' ? 3 : 1));
    const stockAccount = this.stockAccounts.find((s) => s.accountTypeId === accountTypeId);
    if (stockAccount && !req.rechargeOptions?.makeReservation) {
      stockAccount.balance = Math.max(0, Math.round((stockAccount.balance - req.amount) * 100) / 100);
    }

    let message = 'Mobile airtime top-up credited instantly!';
    if (req.rechargeOptions?.makeReservation) {
      message = 'Recharge reserved (30-min hold). Awaiting payment settlement.';
    } else if (isZesa) {
      message = 'ZETDC Electricity Token dispensed and vaulted!';
    } else if (isPinVoucher) {
      message = 'Recharge PIN voucher dispensed and vaulted!';
    } else if (isNyaradzo) {
      message = `Nyaradzo policy ${req.target} payment confirmed.`;
    } else if (isTelOne) {
      message = `TelOne account ${req.target} credited successfully.`;
    } else if (req.productId === 100 || fallbackProductId(req.productId) === 200) {
      message = `Universal pinless airtime (${req.currency}) credited to ${req.target}.`;
    }

    const result: RechargeResponse = {
      reference,
      agentReference: req.agentReference,
      status: req.rechargeOptions?.makeReservation ? 'RESERVED' : 'SUCCESS',
      message,
      amount: req.amount,
      discount: 0,
      currency: req.currency,
      target: req.target,
      timestamp: new Date().toISOString(),
      token,
      pin,
      pinSerial,
      kwh,
      units: unitsDescription,
      receiptNumber: `REC-${Date.now().toString().slice(-8)}`,
      customerName: customer.customerName,
      initialBalance: 0.42,
      finalBalance: req.amount + 0.42,
      stockAccount: stockAccount
        ? { accountTypeId: stockAccount.accountTypeId, name: stockAccount.name, balance: stockAccount.balance }
        : undefined
    };

    this.rememberTransaction(req.agentReference, result);
    return result;
  }

  /**
   * Completes or cancels a reserved recharge via POST /products/recharge/complete
   */
  public async completeReservedRecharge(
    originalReference: string,
    confirmed: boolean = true,
    confirmationData?: string,
    persisted?: RechargeResponse
  ): Promise<RechargeResponse> {
    if (!this.isMockMode && this.usesNetwork) throw new Error('Reservation settlement is disabled for wallet-only deployments.');
    if (!this.isMockMode) {
      try {
        const response = await this.withBearerRetry((token) =>
          this.httpClient.post(
            'products/recharge/complete',
            {
              AgentReference: completionReference(originalReference),
              OriginalReference: originalReference,
              Confirmed: confirmed,
              ConfirmationData: confirmationData || 'Mobile Payment Confirmed'
            },
            {
              headers: token ? { Authorization: `Bearer ${token}` } : undefined
            }
          )
        );

        if (typeof response.data?.successful === 'boolean') {
          const rData = response.data.rechargeData || {};
          return {
            reference: response.data.rechargeId ? `HOT-${response.data.rechargeId}` : `HOT-COMP-${Date.now()}`,
            rechargeId: response.data.rechargeId,
            agentReference: originalReference,
            status: response.data.successful === false ? 'FAILED' : 'SUCCESS',
            message: response.data.message || 'Reserved recharge completed via live V3 API',
            amount: Number(response.data.amount || 0),
            currency: this.transactionStore.get(originalReference)?.currency ?? accountCurrency(Number(response.data.balance?.accountTypeId || 3)),
            target: rData.Target || this.transactionStore.get(originalReference)?.target || '',
            timestamp: new Date().toISOString(),
            token: rData.Token,
            pin: rData.PIN || rData.Pin,
            kwh: rData.Kwh ? parseFloat(rData.Kwh) : undefined,
            stockAccount: response.data.balance,
            rechargeData: rData
          };
        }
      } catch {
        throw new Error('HOT V3 reservation completion could not be confirmed.');
      }
      throw new Error('HOT V3 returned no reservation completion result.');
    }

    const existing = this.transactionStore.get(originalReference) ?? persisted;
    if (!existing) {
      throw new Error(`Reserved transaction ${originalReference} not found`);
    }

    if (existing.status !== 'RESERVED') return existing;
    if (!confirmed) {
      existing.status = 'FAILED';
      existing.message = 'Reserved transaction cancelled by user/system.';
      this.rememberTransaction(originalReference, existing);
      return existing;
    }

    existing.status = 'SUCCESS';
    existing.message = 'Reserved recharge successfully settled and fulfilled!';
    if (!existing.token && (existing.target.length === 11 || existing.target.length === 12)) {
      existing.token = generateZesaToken();
    }
    this.rememberTransaction(originalReference, existing);
    return existing;
  }

  /**
   * Queries a previous transaction via GET /query/transaction/{AgentReference}
   */
  public async checkTransaction(agentReference: string): Promise<RechargeResponse | undefined> {
    if (!this.isMockMode) {
      try {
        const response = await this.withBearerRetry((token) =>
          this.httpClient.get(`query/transaction/${encodeURIComponent(agentReference)}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : undefined
          })
        );

        if (response.data) {
          let parsedRaw: any = {};
          try {
            parsedRaw =
              typeof response.data.rawData === 'string'
                ? JSON.parse(response.data.rawData)
                : response.data.rawData || response.data;
          } catch {
            return this.transactionStore.get(agentReference);
          }
          const existing = this.transactionStore.get(agentReference);
          if (!parsedRaw || typeof parsedRaw !== 'object') return existing;
          const state = String(parsedRaw.status || '').toUpperCase();
          const status: RechargeResponse['status'] =
            state === 'RESERVED' || state === 'PENDING' || state === 'SUCCESS' || state === 'FAILED'
              ? state : parsedRaw.successful === false ? 'FAILED' : parsedRaw.successful === true ? 'SUCCESS' : 'PENDING';
          const rechargeData = parsedRaw.rechargeData || {};
          return {
            reference: response.data.transactionReference || existing?.reference || agentReference,
            agentReference,
            status,
            message: parsedRaw.message || existing?.message || 'Transaction status verified via HOT V3 API',
            amount: Number(parsedRaw.amount ?? existing?.amount ?? 0),
            currency: existing?.currency || accountCurrency(Number(parsedRaw.balance?.accountTypeId || 3)),
            target: existing?.target || parsedRaw.rechargeData?.Target || '',
            timestamp: existing?.timestamp || new Date().toISOString(),
            token: rechargeData.Token || rechargeData.token || existing?.token,
            receiptNumber: rechargeData.ReceiptNumber || (parsedRaw.rechargeId ? 'REC-' + parsedRaw.rechargeId : existing?.receiptNumber),
            pinSerial: rechargeData.Serial || rechargeData.SerialNumber || existing?.pinSerial,
            stockAccount: parsedRaw.balance,
            pin: parsedRaw.rechargeData?.PIN || parsedRaw.rechargeData?.Pin || existing?.pin,
            kwh: parsedRaw.rechargeData?.Kwh ? parseFloat(parsedRaw.rechargeData.Kwh) : existing?.kwh,
            rechargeData: parsedRaw
          };
        }
      } catch (err: any) {
        // A failed status query is not evidence that the recharge failed.
      }
    }

    return this.transactionStore.get(agentReference);
  }

  public getAllTransactions(): RechargeResponse[] {
    return Array.from(this.transactionStore.values()).reverse();
  }
}

export const hotRechargeAdapter = new HotRechargeV3Adapter();
