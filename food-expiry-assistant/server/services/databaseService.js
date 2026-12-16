import { env } from '../config/env.js';
import { supabaseAdmin, supabasePublic } from '../config/supabase.js';

/**
 * Verifies Supabase connectivity and confirms all 4 essential Phase 1 tables
 * (stores, profiles, products, product_batches) exist.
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
    const [storesRes, profilesRes, productsRes, batchesRes] = await Promise.all([
      client.from('stores').select('id', { count: 'exact' }).limit(1),
      client.from('profiles').select('id', { count: 'exact' }).limit(1),
      client.from('products').select('id', { count: 'exact' }).limit(1),
      client.from('product_batches').select('id', { count: 'exact' }).limit(1),
    ]);

    const queryError =
      storesRes.error || profilesRes.error || productsRes.error || batchesRes.error;

    if (queryError) {
      return {
        configured: true,
        connected: false,
        status: 'schema_or_connection_error',
        message: queryError.message,
        hint: 'Run supabase/001_initial_schema.sql (or 003_migrate_to_simple.sql on an existing DB) in Supabase SQL Editor.',
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      configured: true,
      connected: true,
      status: 'healthy',
      mode: supabaseAdmin ? 'service_role' : 'anon',
      counts: {
        stores: storesRes.count ?? 0,
        profiles: profilesRes.count ?? 0,
        products: productsRes.count ?? 0,
        batches: batchesRes.count ?? 0,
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
