import { env } from '../config/env.js';
import { checkDatabaseConnection } from '../services/databaseService.js';

export function getHealth(_req, res) {
  res.status(200).json({
    success: true,
    data: {
      service: 'Food Expiry Assistant API',
      status: 'healthy',
      phase: 8,
      environment: env.nodeEnv,
      supabaseConfigured: env.supabase.isConfigured,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
    },
  });
}

export async function getDatabaseHealth(_req, res, next) {
  try {
    const dbStatus = await checkDatabaseConnection();
    const httpStatus = !dbStatus.configured || dbStatus.connected ? 200 : 503;
    res.status(httpStatus).json({
      success: dbStatus.connected || !dbStatus.configured,
      data: dbStatus,
    });
  } catch (err) {
    next(err);
  }
}
