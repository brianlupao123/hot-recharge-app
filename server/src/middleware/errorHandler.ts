import type { ErrorRequestHandler, RequestHandler } from 'express';

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const bodyError = error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large';
  if (error instanceof HttpError) {
    res.status(error.status).json({ success: false, error: error.message });
  } else if (bodyError) {
    res.status(error.status).json({ success: false, error: 'Invalid JSON request body.' });
  } else {
    console.error('[Gateway] Request failed', { correlationId: res.locals.correlationId });
    res.status(500).json({ success: false, error: 'Internal gateway error.' });
  }
};

export function asyncHandler(handler: RequestHandler): RequestHandler {
  return (req, res, next) => { Promise.resolve(handler(req, res, next)).catch(next); };
}
