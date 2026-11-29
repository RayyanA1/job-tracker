import type { ErrorRequestHandler, Request } from 'express';
import { logger } from '../utils/logger.ts';

export function logServerError(req: Request, status: number, error: Error) {
  if (status < 500) return;
  logger.error(
    {
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status,
      err: error,
    },
    'API request failed',
  );
}

export const handleApiError: ErrorRequestHandler = (
  error: Error & { status?: number },
  req,
  res,
  _next,
) => {
  const status = error.status ?? 500;
  logServerError(req, status, error);
  res.status(status).json({
    error:
      error.status === 400
        ? 'Invalid JSON'
        : 'Unable to save or load data. Please try again.',
  });
};
