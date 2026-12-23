import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto';
import { Router, Request } from 'express';
import { AppServices } from '../serviceContext';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { ProviderEventProcessor } from './providerEventProcessor';

declare global {
  namespace Express { interface Request { rawBody?: Buffer } }
}

function enforceSignature(req: Request, secret: string | undefined, header: string, required: boolean) {
  if (!required && !secret) return;
  const signature = req.get(header) || req.get('X-Signature') || '';
  if (!secret || !req.rawBody || !/^[a-f\d]{64}$/i.test(signature)) throw new HttpError(401, 'Invalid webhook cryptographic signature');
  const expected = createHmac('sha256', secret).update(req.rawBody).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) throw new HttpError(401, 'Invalid webhook cryptographic signature');
}

export function webhookRoutes(services: AppServices) {
  const router = Router();
  const { database, liveGateway, config } = services;
  const required = config.production || liveGateway.getAuthStatus().mode === 'LIVE_HOT_V3';
  // Do not ingest, credit or dispatch merchant notices on a wallet-only deployment.
  if (config.restricted) {
    router.use((_req, _res, next) => next(new HttpError(503, 'Merchant collection is disabled.', {
      code: 'COLLECTION_UNAVAILABLE', phase: 'PRE_DISPATCH', retryable: false
    })));
  }
  const processor = new ProviderEventProcessor(database, liveGateway, { required, config });

  const handlePayment = (provider: 'ecocash' | 'onemoney') => asyncHandler(async (req, res) => {
    const eco = provider === 'ecocash';
    enforceSignature(req, eco ? config.ecocashSecret : config.onemoneySecret, eco ? 'X-EcoCash-Signature' : 'X-OneMoney-Signature', required);
    const result = await processor.processWebhookPayload(provider, req.body ?? {});
    res.status(result.httpStatus).json(
      eco
        ? {
            responseCode: result.responseCode,
            ...(result.duplicate ? { duplicate: true } : {}),
            message: result.message
          }
        : {
            success: result.httpStatus < 500,
            ...(result.duplicate ? { duplicate: true } : {}),
            message: result.message
          }
    );
  });

  router.post('/ecocash', handlePayment('ecocash'));
  router.post('/onemoney', handlePayment('onemoney'));

  router.post('/initiate-payment', (req, res) => {
    if (required) throw new HttpError(503, 'Merchant collection is disabled.');
    const { method, phone, amount, currency, reference } = req.body ?? {};
    if (!method || !phone || !amount) throw new HttpError(400, 'Missing required payment initiation fields (method, phone, amount)');
    const id = reference || 'PAY-' + randomUUID();
    res.json({
      success: true, reference: id, method, phone, amount: Number(amount), currency: currency || 'USD',
      status: 'PENDING_USSD_APPROVAL',
      instruction: required ? 'Awaiting payment provider confirmation.' : 'A preview payment has been initiated.',
      pollUrl: '/api/webhooks/status/' + id
    });
  });
  router.get('/status/:reference', (_req, res) => {
    if (required) throw new HttpError(503, 'Merchant collection is disabled.');
    res.json({ success: true, status: 'PENDING_USSD_APPROVAL' });
  });
  return router;
}
