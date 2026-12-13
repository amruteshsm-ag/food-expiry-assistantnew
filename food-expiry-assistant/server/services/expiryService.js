import { supabaseAdmin } from '../config/supabase.js';
import { resolveStoreScope } from '../middleware/authMiddleware.js';
import {
  ApiError,
  isValidUuid,
  parseNonNegativeInteger,
} from '../utils/validators.js';
import { logActivity } from './activityLogService.js';
import {
  buildFefoQueues,
  classifyBatchExpiry,
  resolveApplicableRule,
} from './expiryEngine.js';

const BATCH_WITH_PRODUCT_SELECT = `
  id,
  product_id,
  store_id,
  batch_number,
  manufacturing_date,
  expiry_date,
  initial_quantity,
  available_quantity,
  date_received,
  status,
  is_date_verified,
  product:products (
    id,
    name,
    sku,
    category,
    brand,
    unit,
    unit_price,
    storage_type,
    aisle_location
  ),
  store:stores (
    id,
    code,
    name
  )
`;

export async function listExpiryRules(reqDb, actor, { storeId } = {}) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);

  let query = reqDb
    .from('expiry_rules')
    .select(
      `
      id,
      store_id,
      category,
      critical_max_days,
      high_max_days,
      medium_max_days,
      low_max_days,
      created_at,
      updated_at,
      store:stores (
        id,
        code,
        name
      )
    `
    )
    .order('store_id', { ascending: true, nullsFirst: true })
    .order('category', { ascending: true, nullsFirst: true });

  if (effectiveStoreId) {
    query = query.or(`store_id.is.null,store_id.eq.${effectiveStoreId}`);
  }

  const { data, error } = await query;
  if (error) {
    throw new ApiError(500, 'EXPIRY_RULES_FETCH_FAILED', error.message);
  }

  return data || [];
}

export async function upsertExpiryRule(reqDb, actor, payload) {
  let targetStoreId = payload.store_id || null;

  if (actor.role === 'store_manager') {
    if (targetStoreId === null || targetStoreId === '') {
      targetStoreId = actor.store_id;
    } else if (targetStoreId !== actor.store_id) {
      throw new ApiError(
        403,
        'STORE_ACCESS_DENIED',
        'Store managers can only configure expiry rules for their own store.'
      );
    }
  } else if (actor.role !== 'super_admin') {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Only Super Admins and Store Managers can configure expiry rules.'
    );
  }

  if (targetStoreId && !isValidUuid(targetStoreId)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid store_id format.');
  }

  const category =
    payload.category && String(payload.category).trim()
      ? String(payload.category).trim()
      : null;

  const critical = parseNonNegativeInteger(payload.critical_max_days, 'Critical max days');
  const high = parseNonNegativeInteger(payload.high_max_days, 'High priority max days');
  const medium = parseNonNegativeInteger(payload.medium_max_days, 'Medium priority max days');
  const low = parseNonNegativeInteger(payload.low_max_days, 'Low priority max days');

  if (!(critical <= high && high <= medium && medium <= low)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Thresholds must follow: Critical <= High <= Medium <= Low days.'
    );
  }

  // Locate existing rule matching (store_id, category) case-insensitively
  let lookup = reqDb.from('expiry_rules').select('id');
  lookup = targetStoreId ? lookup.eq('store_id', targetStoreId) : lookup.is('store_id', null);
  lookup = category ? lookup.ilike('category', category) : lookup.is('category', null);

  const { data: existing, error: lookupErr } = await lookup.maybeSingle();
  if (lookupErr) {
    throw new ApiError(500, 'RULE_LOOKUP_FAILED', lookupErr.message);
  }

  const writer = actor.role === 'super_admin' ? supabaseAdmin : reqDb;
  let savedRule;

  if (existing) {
    const { data, error } = await writer
      .from('expiry_rules')
      .update({
        critical_max_days: critical,
        high_max_days: high,
        medium_max_days: medium,
        low_max_days: low,
      })
      .eq('id', existing.id)
      .select()
      .single();

    if (error) {
      throw new ApiError(500, 'RULE_UPDATE_FAILED', error.message);
    }
    savedRule = data;
  } else {
    const { data, error } = await writer
      .from('expiry_rules')
      .insert({
        store_id: targetStoreId,
        category,
        critical_max_days: critical,
        high_max_days: high,
        medium_max_days: medium,
        low_max_days: low,
        created_by: actor.id,
      })
      .select()
      .single();

    if (error) {
      throw new ApiError(500, 'RULE_CREATE_FAILED', error.message);
    }
    savedRule = data;
  }

  await logActivity({
    storeId: targetStoreId,
    userId: actor.id,
    action: 'EXPIRY_RULE_SAVED',
    entityType: 'expiry_rule',
    entityId: savedRule.id,
    details: {
      store_id: targetStoreId,
      category,
      critical_max_days: critical,
      high_max_days: high,
      medium_max_days: medium,
      low_max_days: low,
    },
  });

  return savedRule;
}

export async function deleteExpiryRule(reqDb, actor, ruleId) {
  if (!isValidUuid(ruleId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid expiry rule ID.');
  }

  const { data: existing, error: fetchErr } = await reqDb
    .from('expiry_rules')
    .select('id, store_id, category')
    .eq('id', ruleId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, 'RULE_LOOKUP_FAILED', fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, 'RULE_NOT_FOUND', 'Expiry rule not found.');
  }

  if (actor.role === 'store_manager' && existing.store_id !== actor.store_id) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Store managers can only delete rules belonging to their own store.'
    );
  }

  const { error: delErr } = await reqDb
    .from('expiry_rules')
    .delete()
    .eq('id', ruleId);

  if (delErr) {
    throw new ApiError(500, 'RULE_DELETE_FAILED', delErr.message);
  }

  await logActivity({
    storeId: existing.store_id,
    userId: actor.id,
    action: 'EXPIRY_RULE_DELETED',
    entityType: 'expiry_rule',
    entityId: ruleId,
    details: { category: existing.category },
  });

  return { deleted: true, id: ruleId };
}

export async function getFefoOverview(
  reqDb,
  actor,
  { storeId, category = '', priority = '', includeNormal = true } = {}
) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);

  const rules = await listExpiryRules(reqDb, actor, { storeId: effectiveStoreId });

  let batchQuery = reqDb
    .from('product_batches')
    .select(BATCH_WITH_PRODUCT_SELECT)
    .neq('status', 'disposed')
    .gt('available_quantity', 0)
    .order('expiry_date', { ascending: true });

  if (effectiveStoreId) {
    batchQuery = batchQuery.eq('store_id', effectiveStoreId);
  }

  const { data: batches, error } = await batchQuery;
  if (error) {
    throw new ApiError(500, 'FEFO_FETCH_FAILED', error.message);
  }

  const classified = (batches || []).map((batch) => {
    const rule = resolveApplicableRule(
      rules,
      batch.store_id,
      batch.product?.category
    );
    return classifyBatchExpiry(batch, rule);
  });

  const { fefoQueue, expiredBatches, summary } = buildFefoQueues(classified);

  let filteredFefo = fefoQueue;
  if (category.trim()) {
    filteredFefo = filteredFefo.filter(
      (b) => b.product?.category?.toLowerCase() === category.trim().toLowerCase()
    );
  }
  if (priority.trim()) {
    filteredFefo = filteredFefo.filter((b) => b.priority === priority.trim());
  } else if (!includeNormal) {
    filteredFefo = filteredFefo.filter((b) => b.priority !== 'normal');
  }

  let filteredExpired = expiredBatches;
  if (category.trim()) {
    filteredExpired = filteredExpired.filter(
      (b) => b.product?.category?.toLowerCase() === category.trim().toLowerCase()
    );
  }

  return {
    fefoQueue: filteredFefo,
    expiredBatches: filteredExpired,
    summary,
  };
}

export async function recalculateBatchStatuses(reqDb, actor, { storeId } = {}) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);
  const rules = await listExpiryRules(reqDb, actor, { storeId: effectiveStoreId });

  let batchQuery = reqDb
    .from('product_batches')
    .select(
      'id, store_id, expiry_date, available_quantity, status, product:products(category, unit_price)'
    )
    .neq('status', 'disposed');

  if (effectiveStoreId) {
    batchQuery = batchQuery.eq('store_id', effectiveStoreId);
  }

  const { data: batches, error } = await batchQuery;
  if (error) {
    throw new ApiError(500, 'RECALCULATE_FETCH_FAILED', error.message);
  }

  let updatedCount = 0;
  for (const batch of batches || []) {
    const rule = resolveApplicableRule(
      rules,
      batch.store_id,
      batch.product?.category
    );
    const evaluated = classifyBatchExpiry(batch, rule);
    if (evaluated.suggested_status !== batch.status) {
      const { error: updErr } = await reqDb
        .from('product_batches')
        .update({ status: evaluated.suggested_status })
        .eq('id', batch.id);
      if (!updErr) {
        updatedCount += 1;
      }
    }
  }

  await logActivity({
    storeId: effectiveStoreId,
    userId: actor.id,
    action: 'BATCH_STATUSES_RECALCULATED',
    entityType: 'product_batch',
    details: { evaluatedCount: (batches || []).length, updatedCount },
  });

  return {
    evaluatedCount: (batches || []).length,
    updatedCount,
  };
}
