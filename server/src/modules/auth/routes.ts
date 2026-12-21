import { Router } from 'express';
import type { DatabaseService } from '../../services/database';
import { validate } from '../../middleware/validate';
import { asyncHandler, HttpError } from '../../middleware/errorHandler';
import { requireSession } from '../../middleware/authenticate';
import { loginSchema, registrationSchema } from './schema';
import { generateToken, publicUser } from './service';

export function publicAuthRoutes(database: DatabaseService, secret: string, lifetimeSeconds?: number) {
  const router = Router();
  router.post('/register', validate(registrationSchema), asyncHandler(async (_req, res) => {
    const input: ReturnType<typeof registrationSchema> = res.locals.input;
    let user;
    try {
      user = await database.registerUser(input.name, input.phone, input.email, input.pin, {
        accountType: input.accountType, nationalId: input.nationalId
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'An account with this phone number or email already exists.') {
        throw new HttpError(400, error.message);
      }
      throw error;
    }
    res.status(201).json({
      success: true, message: 'Account registered successfully.', token: generateToken(user.id, secret, lifetimeSeconds), user: publicUser(user, false)
    });
  }));
  router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
    const { identifier, pin }: ReturnType<typeof loginSchema> = res.locals.input;
    const { user, retryAfter } = await database.attemptLogin(identifier, pin, req.ip);
    if (retryAfter) {
      res.set('Retry-After', String(retryAfter));
      throw new HttpError(429, 'Too many login attempts. Try again later.');
    }
    if (!user) throw new HttpError(401, 'Invalid credentials. Please verify your phone number/email and PIN.');
    res.json({ success: true, message: 'Authentication successful.', token: generateToken(user.id, secret, lifetimeSeconds), user: publicUser(user) });
  }));
  router.post('/logout', (_req, res) => { res.json({ success: true, message: 'Logged out successfully.' }); });
  return router;
}

export function privateAuthRoutes() {
  const router = Router();
  router.get('/me', requireSession, (req, res) => {
    res.json({ success: true, user: publicUser(req.user!) });
  });
  return router;
}
