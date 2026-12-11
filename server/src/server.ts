import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { readConfig } from './config';
import { REQUESTS_PER_MINUTE } from './config/constants';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { apiRouter } from './routes/api';
import { authRouter } from './routes/auth';
import webhooksRouter from './routes/webhooks';

const app = express();
const { port } = readConfig();

// Security Headers Middleware
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});

// Per-Endpoint Sliding-Window Rate Limiters (Auth, Registration, Recharge, Default)
function createEndpointLimiter(maxPerMinute: number, scopeName: string) {
  const counts = new Map<string, { count: number; resetTime: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
    const key = `${scopeName}:${ip}`;
    const now = Date.now();
    const record = counts.get(key);

    if (!record || now > record.resetTime) {
      counts.set(key, { count: 1, resetTime: now + 60 * 1000 });
      return next();
    }

    record.count += 1;
    if (record.count > maxPerMinute) {
      res.setHeader('Retry-After', '60');
      return res.status(429).json({
        success: false,
        scope: scopeName,
        error: `Rate limit exceeded on ${scopeName}. Please retry after 60 seconds.`
      });
    }
    next();
  };
}

// Bot / Automated Scanner Rejection Guard for Public Auth Endpoints
app.use('/api/auth/register', (req: Request, res: Response, next: NextFunction) => {
  const ua = String(req.headers['user-agent'] || '').toLowerCase();
  if (!ua || ua.includes('sqlmap') || ua.includes('nikto') || ua.includes('masscan')) {
    return res.status(403).json({
      success: false,
      error: 'Automated bot request blocked by HOT Recharge Gateway WAF.'
    });
  }
  next();
});

app.use('/api/auth/register', createEndpointLimiter(REQUESTS_PER_MINUTE.register, 'register'));
app.use('/api/auth/login', createEndpointLimiter(REQUESTS_PER_MINUTE.login, 'login'));
app.use('/api/v3/recharge', createEndpointLimiter(REQUESTS_PER_MINUTE.recharge, 'recharge'));
app.use(createEndpointLimiter(REQUESTS_PER_MINUTE.global, 'global'));

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// API Routes
app.use('/api/auth', authRouter);
app.use('/api/v3', apiRouter);
app.use('/api/webhooks', webhooksRouter);

// Health & System Info
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'HEALTHY',
    service: 'HOT Recharge V3 API Gateway & Simulator',
    competition: 'Computer Society of Zimbabwe (CSZ) Hackathon 2026',
    author: 'Brian Lupao',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    supportedProviders: ['ZETDC', 'Econet', 'NetOne', 'Telecel', 'TelOne', 'Nyaradzo'],
    paymentRails: ['EcoCash', 'OneMoney', 'InnBucks', 'Card', 'Wallet'],
    environment: process.env.NODE_ENV || 'production'
  });
});

const server = http.createServer(app);

// WebSockets Server for Real-Time Token Delivery & Payment Status
export const wss = new WebSocketServer({ server });

wss.on('connection', (ws: WebSocket) => {
  console.log('[WebSocket] Mobile client connected to live token event stream');
  ws.send(JSON.stringify({ type: 'CONNECTED', message: 'Connected to HOT Recharge Push Gateway' }));
});

// Broadcast helper for server-to-client events
export function broadcastEvent(event: { type: string; payload: any }) {
  const data = JSON.stringify(event);
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(data);
    }
  });
}

// Graceful Shutdown Handler
process.on('SIGTERM', () => {
  console.log('[Server] SIGTERM received, gracefully closing HTTP and WebSocket servers...');
  wss.close();
  server.close(() => {
    console.log('[Server] Process terminated cleanly.');
    process.exit(0);
  });
});

server.listen(port, () => {
  console.log(`=======================================================`);
  console.log(`  HOT RECHARGE V3 GATEWAY & SIMULATOR RUNNING`);
  console.log(`  Port: http://localhost:${port}`);
  console.log(`  Health Check: http://localhost:${port}/api/health`);
  console.log(`  CSZ Hackathon Build - Authored by Brian Lupao`);
  console.log(`=======================================================`);
});
