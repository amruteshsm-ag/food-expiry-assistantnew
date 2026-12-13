import { supabaseAdmin } from '../config/supabase.js';
import { logger } from '../utils/logger.js';

/**
 * Records an operational or security event in activity_logs without blocking
 * the primary request flow if logging fails.
 */
export async function logActivity({
  storeId = null,
  userId = null,
  action,
  entityType,
  entityId = null,
  details = {},
}) {
  if (!supabaseAdmin) return;

  try {
    const { error } = await supabaseAdmin.from('activity_logs').insert({
      store_id: storeId,
      user_id: userId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      details,
    });

    if (error) {
      logger.warn('Failed to write activity log', { action, message: error.message });
    }
  } catch (err) {
    logger.warn('Unexpected error writing activity log', { action, message: err.message });
  }
}
