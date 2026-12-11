import type {
  Product, StockItem, StockAccountBalance, CustomerVerification, RechargeRequest, RechargeResponse
} from '../entities/hotV3';

export interface IHotV3Gateway {
  getProducts(productId?: number, forceRefresh?: boolean): Promise<Product[]>;
  getProductStock(productId: number, forceRefresh?: boolean): Promise<StockItem[]>;
  getStockAccounts(accountTypeId?: number): Promise<StockAccountBalance[]>;
  verifyCustomer(productId: number, accountNumber: string): Promise<CustomerVerification>;
  recharge(request: RechargeRequest): Promise<RechargeResponse>;
  completeReservedRecharge(reference: string, confirmed?: boolean, confirmationData?: string, persisted?: RechargeResponse): Promise<RechargeResponse>;
  checkTransaction(reference: string): Promise<RechargeResponse | undefined>;
}
