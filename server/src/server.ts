import 'dotenv/config';
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { createApp } from './app';
import { readConfig } from './config';
import { HotRechargeV3Adapter } from './infrastructure/hot-v3/hotRechargeV3Adapter';
import { RechargeRecoveryWorker } from './modules/recharges/recoveryWorker';
import type { DatabaseService } from './services/database';

const config = readConfig();
const liveGateway = new HotRechargeV3Adapter(config.hot);
const app = createApp({ config, gateway: liveGateway });
const database: DatabaseService = app.locals.database;
const previewDatabase: DatabaseService = app.locals.previewDatabase;
const recoveryWorker = new RechargeRecoveryWorker(database, liveGateway, { config });
const server = createServer(app);
export const wss = new WebSocketServer({ server });

wss.on('connection', (socket: WebSocket) => {
  if (config.restricted) { socket.close(1008, 'Use authenticated transaction polling.'); return; }
  socket.send(JSON.stringify({ type: 'CONNECTED', message: 'Connected to HOT Recharge Push Gateway' }));
});

export function broadcastEvent(event: { type: string; payload: unknown }) {
  if (config.restricted) return;
  const data = JSON.stringify(event);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(data);
  }
}

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  const cutoff = setTimeout(() => {
    for (const socket of wss.clients) socket.terminate();
    server.closeAllConnections();
  }, 8_000);
  cutoff.unref();
  await Promise.all([
    new Promise<void>(resolve => server.close(() => resolve())),
    new Promise<void>(resolve => wss.close(() => resolve()))
  ]);
  clearTimeout(cutoff);
  await recoveryWorker.stop();
  await Promise.all([...new Set([database, previewDatabase])].map(item => item.store.close()));
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => {
  void shutdown().catch(() => { process.exitCode = 1; });
});

async function start() {
  const readiness = await database.checkReadiness();
  if (!readiness.ok) throw new Error('Database readiness check failed.');
  if (!shuttingDown) {
    if (!config.restricted || liveGateway.getAuthStatus().mode === 'LIVE_HOT_V3') recoveryWorker.start();
    server.listen(config.port, () => console.log('HOT Recharge gateway listening on port ' + config.port));
  }
}

void start().catch(async () => {
  console.error('[Gateway] Database initialization failed.');
  await shutdown();
  process.exitCode = 1;
});
