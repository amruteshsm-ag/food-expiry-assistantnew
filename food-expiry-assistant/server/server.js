import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import {
  apiRateLimiter,
  authRateLimiter,
  securityHeadersMiddleware,
} from './middleware/securityMiddleware.js';
import apiRoutes from './routes/index.js';
import { logger } from './utils/logger.js';

const app = express();

// Trust proxy headers when hosted behind Render/Nginx/Railway
if (env.isProduction) {
  app.set('trust proxy', 1);
}

// Security headers & CORS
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

// Lightweight request logger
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

// Rate limiting on auth and API endpoints
app.use('/api/auth/login', authRateLimiter);
app.use('/api/auth/bootstrap', authRateLimiter);
app.use('/api/auth/refresh', authRateLimiter);
app.use('/api', apiRateLimiter);

// API routes
app.use('/api', apiRoutes);

// Optional single-server static frontend hosting (SERVE_CLIENT=true)
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const clientDistDir = path.resolve(currentDir, '../client/dist');
if (env.serveClient && fs.existsSync(clientDistDir)) {
  app.use(express.static(clientDistDir));
  app.get(/^(?!\/api).*/, (_req, res) => {
    res.sendFile(path.join(clientDistDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      message: 'Food Expiry Assistant Backend API is running. Use /api/health to verify status.',
    });
  });
}

// 404 and central error handling
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(env.port, () => {
  logger.info(`Server listening on http://localhost:${env.port}`, {
    environment: env.nodeEnv,
    allowedOrigins: env.allowedOrigins,
  });
});

export default app;
