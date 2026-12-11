import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../../src/app';

export async function startHttp(app = createApp()) {
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const root = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  return {
    app,
    async request(route: string, input?: unknown, headers: Record<string, string> = {}) {
      const response = await fetch(root + route, {
        method: input === undefined ? 'GET' : 'POST',
        headers: { ...(input === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
        body: input === undefined ? undefined : JSON.stringify(input)
      });
      return { status: response.status, headers: response.headers, data: await response.json() };
    },
    async close() {
      await new Promise<void>(resolve => server.close(() => resolve()));
      await app.locals.database.store.close();
      if (app.locals.previewDatabase !== app.locals.database) await app.locals.previewDatabase.store.close();
    }
  };
}

export async function candidateAuth(http: Awaited<ReturnType<typeof startHttp>>) {
  const result = await http.request('/api/auth/login', { identifier: 'lupaobrian98@gmail.com', pin: '1234' });
  return { Authorization: 'Bearer ' + result.data.token };
}
