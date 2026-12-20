import type { ErrorRequestHandler, RequestHandler } from 'express';

export type FinancialExecutionPhase =
  | 'VALIDATION'
  | 'PRE_DISPATCH'
  | 'LOCAL_COMMITTED'
  | 'EXTERNAL_DISPATCHED'
  | 'EXTERNAL_UNCERTAIN'
  | 'DEFINITIVE_SUCCESS'
  | 'DEFINITIVE_FAILURE'
  | 'REFUND_COMPLETED';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly options?: { code?: string; retryable?: boolean; phase?: FinancialExecutionPhase }
  ) {
    super(message);
  }
  get code(): string | undefined {
    return this.options?.code;
  }
  get retryable(): boolean | undefined {
    return this.options?.retryable;
  }
  get phase(): FinancialExecutionPhase | undefined {
    return this.options?.phase;
  }
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const bodyError = error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large';
  if (error instanceof HttpError) {
    res.status(error.status).json({
      success: false,
      error: error.message,
      ...(error.code ? { code: error.code } : {}),
      ...(error.phase ? { phase: error.phase } : {}),
      ...(error.retryable !== undefined ? { retryable: error.retryable } : {})
    });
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
