import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import cors from 'cors';
import express from 'express';
import { readConfig, type Config } from './config';
import { REQUESTS_PER_MINUTE } from './config/constants';
import { createDatabase, type DatabaseService } from './services/database';
import { HotRechargeV3Adapter } from './infrastructure/hot-v3/hotRechargeV3Adapter';
import { botWafGuard } from './middleware/botWafGuard';
import { correlationId } from './middleware/correlationId';
import { errorHandler } from './middleware/errorHandler';
import { rateLimiter } from './middleware/rateLimiter';
import { securityHeaders } from './middleware/securityHeaders';
import { apiRouter } from './router';

const localSecret = randomUUID();

export function createApp(options: { config?: Config; database?: DatabaseService; gateway?: HotRechargeV3Adapter } = {}) {
  const config = options.config ?? readConfig();
  const database = options.database ?? createDatabase(config);
  const liveGateway = options.gateway ?? new HotRechargeV3Adapter(config.hot);
  const previewGateway = new HotRechargeV3Adapter({ baseUrl: config.hot.baseUrl, accessCode: undefined, password: undefined, apiToken: undefined });
  const previewDatabase = liveGateway.getAuthStatus().mode === 'LIVE_HOT_V3'
    ? createDatabase({ ...config, production: false, storeDriver: 'json',
      ledgerPath: config.ledgerPath ? config.ledgerPath + '.preview' : join(tmpdir(), 'hot-preview-' + randomUUID() + '.json') })
    : database;
  const app = express();
  app.locals.database = database;
  app.locals.previewDatabase = previewDatabase;
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  app.use(correlationId, securityHeaders);
  const origins = config.corsOrigin?.split(',').map(origin => origin.trim()).filter(Boolean);
  app.use(cors({
    origin: !origins?.length || origins.includes('*') ? '*' : origins,
    exposedHeaders: ['X-Correlation-Id', 'Retry-After']
  }));
  app.use('/api', rateLimiter(REQUESTS_PER_MINUTE.global, 'global'));
  app.use('/api/auth/register', rateLimiter(REQUESTS_PER_MINUTE.register, 'register'), botWafGuard);
  app.use('/api/auth/login', rateLimiter(REQUESTS_PER_MINUTE.login, 'login'));
  app.use('/api/v3/recharge', rateLimiter(REQUESTS_PER_MINUTE.recharge, 'recharge'));
  app.use(express.json({ limit: '1mb', verify(req, _res, bytes) {
    if (req.url?.startsWith('/api/webhooks/')) (req as express.Request).rawBody = bytes;
  } }));
  app.use('/api', apiRouter({ config, database, previewDatabase, liveGateway, previewGateway, sessionSecret: config.jwtSecret ?? localSecret }));
  app.use(errorHandler);
  return app;
}
