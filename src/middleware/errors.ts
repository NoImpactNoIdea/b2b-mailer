import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

// Stable codes the frontend can branch on. Add freely; never reuse a value.
export const ErrorCode = {
  ValidationFailed: 'validation_failed',
  Unauthorized: 'unauthorized',
  Forbidden: 'forbidden',
  NotFound: 'not_found',
  Conflict: 'conflict',
  RateLimited: 'rate_limited',
  Internal: 'internal',
  AlreadyAuthenticated: 'already_authenticated',
  InvalidCredentials: 'invalid_credentials',
  InvalidResetToken: 'invalid_reset_token',
} as const;
export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export class HttpError extends Error {
  status: number;
  code: ErrorCode;
  details?: unknown;
  constructor(
    status: number,
    message: string,
    code: ErrorCode = ErrorCode.Internal,
    details?: unknown,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFoundHandler = (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Not Found', code: ErrorCode.NotFound });
};

export const errorHandler = (err: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      code: ErrorCode.ValidationFailed,
      details: err.flatten(),
    });
  }

  if (err instanceof HttpError) {
    if (err.status >= 500) {
      req.log?.error({ err }, 'http error');
    } else {
      req.log?.warn(
        { err: { message: err.message, code: err.code, status: err.status } },
        'http error',
      );
    }
    return res.status(err.status).json({
      error: err.message,
      code: err.code,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  req.log?.error({ err }, 'unhandled error');
  return res.status(500).json({ error: 'Internal Server Error', code: ErrorCode.Internal });
};
