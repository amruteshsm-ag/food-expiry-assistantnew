import { resolveStoreScope } from '../middleware/authMiddleware.js';
import { logger } from '../utils/logger.js';
import {
  ApiError,
  isValidUuid,
  parsePagination,
} from '../utils/validators.js';
import { logActivity } from './activityLogService.js';
import {
  buildAlertCandidateForBatch,
  buildQuantityChangeAlertCandidate,
} from './alertRulesEngine.js';
import { classifyBatchExpiry, resolveApplicableRule } from './expiryEngine.js';
import { listExpiryRules } from './expiryService.js';

const VALID_ALERT_STATUSES = ['open', 'acknowledged', 'resolved', 'dismissed'];
const VALID_ALERT_PRIORITIES = ['critical', 'high', 'medium', 'low'];
const VALID_ALERT_TYPES = [
  'approaching_expiry',
  'critical_batch',
  'expired',
  'quantity_changed',
  'review_required',
];

const ALERT_SELECT = `
  id,
  store_id,
  product_id,
  batch_id,
  alert_type,
  priority,
  title,
  message,
  recommended_action,
  status,
  dedupe_key,
  acknowledged_by,
  acknowledged_at,
  resolved_at,
  created_at,
  updated_at,
  product:products (
    id,
    name,
    sku,
    category,
    unit
  ),
  batch:product_batches (
    id,
    batch_number,
    expiry_date,
    available_quantity,
    status
  ),
  store:stores (
    id,
    code,
    name
  )
`;

async function insertAlertDeduplicated(reqDb, { storeId, productId, batchId, candidate }) {
  const { error } = await reqDb.from('expiry_alerts').insert({
    store_id: storeId,
    product_id: productId,
    batch_id: batchId,
    alert_type: candidate.alert_type,
    priority: candidate.priority,
    title: candidate.title,
    message: candidate.message,
    recommended_action: candidate.recommended_action,
    status: 'open',
    dedupe_key: candidate.dedupe_key,
  });

  if (error) {
    // 23505 = unique violation on uq_expiry_alerts_open_dedupe -> already active
    if (error.code === '23505') {
      return { inserted: false, duplicate: true };
    }
    throw new ApiError(500, 'ALERT_INSERT_FAILED', error.message);
  }

  return { inserted: true, duplicate: false };
}

export async function listAlerts(
  reqDb,
  actor,
  { storeId, status = '', priority = '', alertType = '', page, limit } = {}
) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);
  const pagination = parsePagination({ page, limit });

  let query = reqDb
    .from('expiry_alerts')
    .select(ALERT_SELECT, { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(pagination.from, pagination.to);

  if (effectiveStoreId) {
    query = query.eq('store_id', effectiveStoreId);
  }
  if (status && status !== 'all') {
    if (!VALID_ALERT_STATUSES.includes(status)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid alert status filter.');
    }
    query = query.eq('status', status);
  }
  if (priority) {
    if (!VALID_ALERT_PRIORITIES.includes(priority)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid alert priority filter.');
    }
    query = query.eq('priority', priority);
  }
  if (alertType) {
    if (!VALID_ALERT_TYPES.includes(alertType)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid alertType filter.');
    }
    query = query.eq('alert_type', alertType);
  }

  const { data: alerts, count, error } = await query;
  if (error) {
    throw new ApiError(500, 'ALERTS_FETCH_FAILED', error.message);
  }

  // Summary counts for open/acknowledged alerts in scope
  let summaryQuery = reqDb
    .from('expiry_alerts')
    .select('priority, status')
    .in('status', ['open', 'acknowledged']);

  if (effectiveStoreId) {
    summaryQuery = summaryQuery.eq('store_id', effectiveStoreId);
  }

  const { data: activeRows } = await summaryQuery;
  const summary = {
    open: 0,
    acknowledged: 0,
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };

  for (const row of activeRows || []) {
    if (row.status === 'open') summary.open += 1;
    if (row.status === 'acknowledged') summary.acknowledged += 1;
    if (row.priority in summary) summary[row.priority] += 1;
  }

  const total = count ?? (alerts || []).length;
  return {
    alerts: alerts || [],
    summary,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
    },
  };
}

/**
 * Evaluates batches in scope against expiry rules, auto-resolves superseded
 * expiry alerts, and inserts new alerts while preventing duplicates.
 */
export async function syncExpiryAlerts(reqDb, actor, { storeId } = {}) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);
  const rules = await listExpiryRules(reqDb, actor, { storeId: effectiveStoreId });

  let batchQuery = reqDb
    .from('product_batches')
    .select(
      `
      id,
      product_id,
      store_id,
      batch_number,
      expiry_date,
      available_quantity,
      status,
      is_date_verified,
      product:products (
        id,
        name,
        category,
        unit,
        unit_price
      )
    `
    );

  if (effectiveStoreId) {
    batchQuery = batchQuery.eq('store_id', effectiveStoreId);
  }

  const { data: batches, error: batchErr } = await batchQuery;
  if (batchErr) {
    throw new ApiError(500, 'ALERT_SYNC_BATCH_ERROR', batchErr.message);
  }

  let openAlertsQuery = reqDb
    .from('expiry_alerts')
    .select('id, batch_id, alert_type, dedupe_key, status')
    .in('status', ['open', 'acknowledged']);

  if (effectiveStoreId) {
    openAlertsQuery = openAlertsQuery.eq('store_id', effectiveStoreId);
  }

  const { data: existingAlerts, error: existingErr } = await openAlertsQuery;
  if (existingErr) {
    throw new ApiError(500, 'ALERT_SYNC_LOOKUP_ERROR', existingErr.message);
  }

  const openAlertsByBatch = new Map();
  const activeDedupeKeys = new Set();
  for (const alert of existingAlerts || []) {
    activeDedupeKeys.add(alert.dedupe_key);
    const list = openAlertsByBatch.get(alert.batch_id) || [];
    list.push(alert);
    openAlertsByBatch.set(alert.batch_id, list);
  }

  let createdCount = 0;
  let resolvedCount = 0;
  let skippedDuplicates = 0;

  for (const batch of batches || []) {
    const rule = resolveApplicableRule(
      rules,
      batch.store_id,
      batch.product?.category
    );
    const classified = classifyBatchExpiry(batch, rule);
    const candidate = buildAlertCandidateForBatch(classified);

    const batchOpenAlerts = openAlertsByBatch.get(batch.id) || [];
    const expiryAlertTypes = new Set([
      'expired',
      'critical_batch',
      'approaching_expiry',
      'review_required',
    ]);

    // Auto-resolve superseded expiry-state alerts when a batch escalates or clears
    const alertsToResolve = batchOpenAlerts.filter(
      (a) =>
        expiryAlertTypes.has(a.alert_type) &&
        (!candidate || a.dedupe_key !== candidate.dedupe_key)
    );

    if (alertsToResolve.length > 0) {
      const ids = alertsToResolve.map((a) => a.id);
      const { error: resErr } = await reqDb
        .from('expiry_alerts')
        .update({
          status: 'resolved',
          resolved_at: new Date().toISOString(),
        })
        .in('id', ids);

      if (!resErr) {
        resolvedCount += ids.length;
      }
    }

    if (!candidate) continue;

    if (activeDedupeKeys.has(candidate.dedupe_key)) {
      skippedDuplicates += 1;
      continue;
    }

    const res = await insertAlertDeduplicated(reqDb, {
      storeId: batch.store_id,
      productId: batch.product_id,
      batchId: batch.id,
      candidate,
    });

    if (res.inserted) {
      createdCount += 1;
      activeDedupeKeys.add(candidate.dedupe_key);
    } else if (res.duplicate) {
      skippedDuplicates += 1;
    }
  }

  await logActivity({
    storeId: effectiveStoreId,
    userId: actor.id,
    action: 'EXPIRY_ALERTS_SYNCED',
    entityType: 'expiry_alert',
    details: {
      evaluatedBatches: (batches || []).length,
      createdCount,
      resolvedCount,
      skippedDuplicates,
    },
  });

  return {
    evaluatedBatches: (batches || []).length,
    createdCount,
    resolvedCount,
    skippedDuplicates,
  };
}

export async function updateAlertStatus(reqDb, actor, alertId, { status }) {
  if (!isValidUuid(alertId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid alert ID format.');
  }

  if (!VALID_ALERT_STATUSES.includes(status)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `status must be one of: ${VALID_ALERT_STATUSES.join(', ')}.`
    );
  }

  const { data: existing, error: fetchErr } = await reqDb
    .from('expiry_alerts')
    .select('id, store_id, status')
    .eq('id', alertId)
    .maybeSingle();

  if (fetchErr) {
    throw new ApiError(500, 'ALERT_LOOKUP_FAILED', fetchErr.message);
  }
  if (!existing) {
    throw new ApiError(404, 'ALERT_NOT_FOUND', 'Alert not found or access denied.');
  }

  resolveStoreScope(actor, existing.store_id);

  const updates = { status };
  const now = new Date().toISOString();
  if (status === 'acknowledged') {
    updates.acknowledged_by = actor.id;
    updates.acknowledged_at = now;
  } else if (status === 'resolved' || status === 'dismissed') {
    updates.resolved_at = now;
  }

  const { data: updated, error: updErr } = await reqDb
    .from('expiry_alerts')
    .update(updates)
    .eq('id', alertId)
    .select(ALERT_SELECT)
    .single();

  if (updErr) {
    throw new ApiError(500, 'ALERT_UPDATE_FAILED', updErr.message);
  }

  await logActivity({
    storeId: updated.store_id,
    userId: actor.id,
    action: 'EXPIRY_ALERT_UPDATED',
    entityType: 'expiry_alert',
    entityId: updated.id,
    details: { status },
  });

  return updated;
}

/**
 * Non-blocking hook called after batch creation or quantity adjustments to
 * immediately evaluate expiry & quantity-change alerts for that batch.
 */
export async function triggerBatchAlertsOnChange(
  reqDb,
  actor,
  batchId,
  { previousQty = null, newQty = null, movementType = null } = {}
) {
  try {
    const { data: batch } = await reqDb
      .from('product_batches')
      .select(
        `
        id,
        product_id,
        store_id,
        batch_number,
        expiry_date,
        available_quantity,
        status,
        is_date_verified,
        product:products (
          id,
          name,
          category,
          unit,
          unit_price
        )
      `
      )
      .eq('id', batchId)
      .maybeSingle();

    if (!batch) return;

    const rules = await listExpiryRules(reqDb, actor, { storeId: batch.store_id });
    const rule = resolveApplicableRule(
      rules,
      batch.store_id,
      batch.product?.category
    );
    const classified = classifyBatchExpiry(batch, rule);

    const expiryCandidate = buildAlertCandidateForBatch(classified);
    if (expiryCandidate) {
      await insertAlertDeduplicated(reqDb, {
        storeId: batch.store_id,
        productId: batch.product_id,
        batchId: batch.id,
        candidate: expiryCandidate,
      });
    } else {
      await reqDb
        .from('expiry_alerts')
        .update({ status: 'resolved', resolved_at: new Date().toISOString() })
        .eq('batch_id', batch.id)
        .in('status', ['open', 'acknowledged']);
    }

    if (previousQty !== null && newQty !== null && movementType) {
      const qtyCandidate = buildQuantityChangeAlertCandidate({
        classifiedBatch: classified,
        previousQty,
        newQty,
        movementType,
      });
      if (qtyCandidate) {
        await insertAlertDeduplicated(reqDb, {
          storeId: batch.store_id,
          productId: batch.product_id,
          batchId: batch.id,
          candidate: qtyCandidate,
        });
      }
    }
  } catch (err) {
    logger.warn('Automatic batch alert hook failed', {
      batchId,
      message: err.message,
    });
  }
}
