import type { RechargeInput, RechargeResult } from '../entities/recharge';

export interface IRechargeRepository {
  recharge(input: RechargeInput): Promise<RechargeResult>;
  reserveRecharge(input: RechargeInput): Promise<RechargeResult>;
  completeRecharge(reservation: RechargeResult, input: RechargeInput): Promise<RechargeResult>;
}
