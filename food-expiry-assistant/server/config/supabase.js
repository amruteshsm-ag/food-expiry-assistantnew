import { createClient } from '@supabase/supabase-js';
import { env } from './env.js';

const baseOptions = {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
};

/**
 * Service-role Supabase client for privileged backend operations.
 * NEVER expose this client or key to the frontend.
 */
export const supabaseAdmin = env.supabase.hasServiceRoleKey
  ? createClient(env.supabase.url, env.supabase.serviceRoleKey, baseOptions)
  : null;

/**
 * Public anon-key Supabase client for auth verification and public queries.
 */
export const supabasePublic = env.supabase.hasAnonKey
  ? createClient(env.supabase.url, env.supabase.anonKey, baseOptions)
  : null;

/**
 * Creates a per-request Supabase client authenticated as the caller's JWT
 * so PostgreSQL Row Level Security (RLS) policies apply automatically.
 */
export function createUserSupabaseClient(accessToken) {
  if (!env.supabase.hasAnonKey) {
    throw new Error('Supabase anon key is not configured.');
  }
  return createClient(env.supabase.url, env.supabase.anonKey, {
    ...baseOptions,
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}
