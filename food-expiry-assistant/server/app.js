import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import {
  apiRateLimiter,
  securityHeadersMiddleware,
} from './middleware/securityMiddleware.js';
import apiRoutes from './routes/index.js';
import { logger } from './utils/logger.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(currentDir, '../client/dist');

/**
 * Builds and configures the Express application instance.
 * Exported separately from server startup so integration tests can bind an ephemeral port.
 */
export function createApp({ enableRequestLogging = true } = {}) {
  const app = express();

  app.use(securityHeadersMiddleware);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (enableRequestLogging) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        logger.info(`${req.method} ${req.originalUrl}`, {
          statusCode: res.statusCode,
          durationMs: Date.now() - start,
        });
      });
      next();
    });
  }

  app.use('/api', apiRateLimiter, apiRoutes);

  if (env.serveClient && fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get(/^\/(?!api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(200).json({
        success: true,
        message: 'Food Expiry Assistant API is running. Check /api/health or /api/health/db.',
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp;
