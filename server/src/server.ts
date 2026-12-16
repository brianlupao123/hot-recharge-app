import 'dotenv/config';
import { createServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { createApp } from './app';
import { readConfig } from './config';
import type { DatabaseService } from './services/database';

const config = readConfig();
const app = createApp({ config });
const database: DatabaseService = app.locals.database;
const previewDatabase: DatabaseService = app.locals.previewDatabase;
const server = createServer(app);
export const wss = new WebSocketServer({ server });

wss.on('connection', (socket: WebSocket) => {
  socket.send(JSON.stringify({ type: 'CONNECTED', message: 'Connected to HOT Recharge Push Gateway' }));
});

export function broadcastEvent(event: { type: string; payload: unknown }) {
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
  await Promise.all([...new Set([database, previewDatabase])].map(item => item.store.close()));
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => {
  void shutdown().catch(() => { process.exitCode = 1; });
});

async function start() {
  const readiness = await database.checkReadiness();
  if (!readiness.ok) throw new Error('Database readiness check failed.');
  if (!shuttingDown) server.listen(config.port, () => console.log('HOT Recharge gateway listening on port ' + config.port));
}

void start().catch(async () => {
  console.error('[Gateway] Database initialization failed.');
  await shutdown();
  process.exitCode = 1;
});
