import { env } from '../config/env.js';
import { supabaseAdmin, supabasePublic } from '../config/supabase.js';

/**
 * Checks whether Supabase is configured and reachable, and verifies that
 * core Phase 2 tables exist (without head:true so missing-table 404s surface).
 */
export async function checkDatabaseConnection() {
  if (!env.supabase.isConfigured) {
    return {
      configured: false,
      connected: false,
      status: 'not_configured',
      message:
        'Supabase credentials are not set in server/.env. Follow docs/SUPABASE_SETUP.md to connect.',
      checkedAt: new Date().toISOString(),
    };
  }

  const client = supabaseAdmin || supabasePublic;

  try {
    const [storesResult, profilesResult, productsResult, batchesResult] = await Promise.all([
      client.from('stores').select('id', { count: 'exact' }).limit(1),
      client.from('profiles').select('id', { count: 'exact' }).limit(1),
      client.from('products').select('id', { count: 'exact' }).limit(1),
      client.from('product_batches').select('id', { count: 'exact' }).limit(1),
    ]);

    const queryError =
      storesResult.error ||
      profilesResult.error ||
      productsResult.error ||
      batchesResult.error;

    if (queryError) {
      return {
        configured: true,
        connected: false,
        status: 'schema_or_connection_error',
        message: queryError.message,
        hint: 'Run supabase/001_initial_schema.sql in your Supabase SQL Editor to create all required tables.',
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      configured: true,
      connected: true,
      status: 'healthy',
      mode: supabaseAdmin ? 'service_role' : 'anon',
      counts: {
        stores: storesResult.count ?? 0,
        profiles: profilesResult.count ?? 0,
        products: productsResult.count ?? 0,
        batches: batchesResult.count ?? 0,
      },
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      status: 'unreachable',
      message: err.message || 'Failed to connect to Supabase.',
      checkedAt: new Date().toISOString(),
    };
  }
}
