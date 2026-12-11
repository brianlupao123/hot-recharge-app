import type { RequestHandler } from 'express';

export function validate<T>(schema: (body: unknown) => T): RequestHandler {
  return (req, res, next) => {
    res.locals.input = schema(req.body);
    next();
  };
}
