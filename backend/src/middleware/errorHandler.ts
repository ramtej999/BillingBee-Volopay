import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '@billingbee/core';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.message,
      code: err.code,
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: err.errors.map((e) => `${e.path.join('.') || 'field'}: ${e.message}`).join('; '),
      code: 'VALIDATION_ERROR',
    });
    return;
  }

  // Handle common PostgreSQL error codes safely
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const pgErr = err as { code?: string; detail?: string };
    if (pgErr.code === '23505') {
      res.status(409).json({
        success: false,
        error: 'A record with the same unique identifier already exists.',
        code: 'CONFLICT',
      });
      return;
    }
    if (pgErr.code === '22P02') {
      res.status(400).json({
        success: false,
        error: 'Invalid identifier format.',
        code: 'INVALID_UUID',
      });
      return;
    }
    if (pgErr.code === '23503') {
      res.status(400).json({
        success: false,
        error: 'Referenced record does not exist.',
        code: 'FOREIGN_KEY_VIOLATION',
      });
      return;
    }
  }

  console.error('Unhandled API error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error.',
    code: 'INTERNAL_ERROR',
  });
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
