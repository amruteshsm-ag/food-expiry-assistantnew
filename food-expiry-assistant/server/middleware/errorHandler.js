import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Handles requests to undefined API routes.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
  });
}

/**
 * Central Express error-handling middleware.
 */
export function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_SERVER_ERROR';
  const message =
    statusCode >= 500 && env.isProduction
      ? 'An unexpected server error occurred'
      : err.message || 'An unexpected server error occurred';

  logger.error('Request failed', {
    method: req.method,
    path: req.originalUrl,
    statusCode,
    message: err.message,
  });

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(env.isProduction ? {} : { stack: err.stack }),
    },
  });
}
