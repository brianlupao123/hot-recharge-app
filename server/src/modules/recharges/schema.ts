import type { RechargeRequest } from '../../domain/entities/hotV3';
import { Money } from '../../domain/value-objects/Money';
import { HttpError } from '../../middleware/errorHandler';

const agentReference = /^[a-z\d_.:/-]{1,128}$/i;

function optionalString(value: unknown, limit: number): string | undefined {
  if (value === undefined || value === null) return;
  if (typeof value !== 'string' || value.length > limit) throw new HttpError(400, 'Invalid recharge option.');
  return value.trim();
}

export function rechargeSchema(value: unknown): RechargeRequest {
  const body = value as Partial<RechargeRequest> | undefined;
  if (!body || typeof body.target !== 'string' || !body.target.trim() || body.target.trim().length > 64
      || !Number.isSafeInteger(body.productId) || body.productId! <= 0 || typeof body.amount !== 'number') {
    throw new HttpError(400, 'Missing required parameters: target, amount, or productId');
  }
  try { Money.recharge(body.amount, body.currency!); }
  catch (error) { throw new HttpError(400, (error as Error).message); }
  const reference = optionalString(body.agentReference, 128);
  if (reference && !agentReference.test(reference)) throw new HttpError(400, 'Invalid agent reference.');
  const options = body.rechargeOptions;
  if (options && (typeof options !== 'object' || Array.isArray(options))) throw new HttpError(400, 'Invalid recharge options.');
  return {
    agentReference: reference ?? '', productId: body.productId!, target: body.target.trim(),
    amount: body.amount, currency: body.currency!, customerSMS: optionalString(body.customerSMS, 320),
    productCode: optionalString(body.productCode ?? options?.productCode, 64),
    notifyNumber: optionalString(body.notifyNumber ?? options?.notifyNumber, 24),
    rechargeOptions: { makeReservation: options?.makeReservation === true, sendReservationSMSToCustomer: options?.sendReservationSMSToCustomer === true }
  };
}

export function completeSchema(value: unknown) {
  const body = value as { agentReference?: unknown; confirmed?: unknown; confirmationData?: unknown } | undefined;
  const reference = optionalString(body?.agentReference, 128);
  if (!reference || !agentReference.test(reference)) throw new HttpError(400, 'agentReference is required');
  if (body?.confirmed !== undefined && typeof body.confirmed !== 'boolean') throw new HttpError(400, 'Invalid confirmation state.');
  return { agentReference: reference, confirmed: body?.confirmed !== false, confirmationData: optionalString(body?.confirmationData, 320) };
}

export function batchSchema(value: unknown) {
  const entries = Array.isArray(value) ? value : (value as { recharges?: unknown } | undefined)?.recharges;
  if (!Array.isArray(entries) || entries.length < 1 || entries.length > 20) throw new HttpError(400, 'Provide between 1 and 20 recharge requests.');
  return entries.map(rechargeSchema);
}
