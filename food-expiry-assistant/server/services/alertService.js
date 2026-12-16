import { ApiError, isValidUuid } from '../utils/validators.js';
import { annotateBatchesWithFefo } from './expiryClassifier.js';

const VALID_ALERT_ACTIONS = ['reviewed', 'removed', 'wasted'];

function parseThreshold(rawValue, fallback) {
  if (rawValue === undefined || rawValue === null || rawValue === '') return fallback;
  const num = Number.parseInt(String(rawValue), 10);
  if (Number.isNaN(num) || num < 0 || num > 90) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Day threshold must be between 0 and 90.');
  }
  return num;
}

export function buildRecommendedAction(batch) {
  if (batch.status === 'removed') return 'Removed from shelf.';
  if (batch.status === 'wasted') return 'Recorded as wasted.';
  if (batch.is_expired) {
    return 'Do not sell — remove from shelf and mark Removed or Wasted.';
  }
  if (batch.priority === 'Urgent') {
    return batch.is_rotate_first
      ? 'FEFO #1 — place at front of shelf and clear first.'
      : 'Urgent — handle after earlier FEFO #1 batch.';
  }
  if (batch.priority === 'Warning') {
    return batch.is_rotate_first
      ? 'FEFO #1 — prioritise ahead of newer stock.'
      : 'Monitor daily sell-through.';
  }
  return 'Standard FEFO rotation.';
}

export function evaluateAlertItems(
  batches = [],
  {
    priority = '',
    includeSafe = false,
    includeHandled = false,
    urgentDays = 3,
    warningDays = 7,
    referenceDateStr,
  } = {}
) {
  const thresholds = {
    urgentMaxDays: urgentDays,
    warningMaxDays: Math.max(urgentDays, warningDays),
  };

  const activeOnly = batches.filter(
    (b) => b.status !== 'removed' && b.status !== 'wasted' && Number(b.quantity) > 0
  );
  const handledOnly = batches.filter(
    (b) => b.status === 'removed' || b.status === 'wasted'
  );

  const annotatedActive = annotateBatchesWithFefo(
    activeOnly,
    thresholds,
    referenceDateStr
  ).map((b) => ({
    ...b,
    recommended_action: buildRecommendedAction(b),
  }));

  const summary = {
    expired: 0,
    urgent: 0,
    warning: 0,
    safe: 0,
    reviewed: 0,
  };

  for (const item of annotatedActive) {
    if (item.priority === 'Expired') summary.expired += 1;
    else if (item.priority === 'Urgent') summary.urgent += 1;
    else if (item.priority === 'Warning') summary.warning += 1;
    else summary.safe += 1;
    if (item.status === 'reviewed') summary.reviewed += 1;
  }

  let items = annotatedActive;
  if (includeHandled) {
    items = annotateBatchesWithFefo(
      handledOnly,
      thresholds,
      referenceDateStr
    ).map((b) => ({
      ...b,
      recommended_action: buildRecommendedAction(b),
    }));
  } else if (priority) {
    items = annotatedActive.filter((b) => b.priority === priority);
  } else if (!includeSafe) {
    items = annotatedActive.filter((b) => b.priority !== 'Safe');
  }

  return {
    items,
    summary,
    thresholds,
  };
}

export async function getExpiryAlerts(reqDb, user, query = {}) {
  const urgentDays = parseThreshold(query.urgentDays, 3);
  const warningDays = parseThreshold(query.warningDays, 7);

  const { data: batches, error } = await reqDb
    .from('product_batches')
    .select(
      `
      id,
      product_id,
      store_id,
      batch_number,
      quantity,
      quantity_unit,
      expiry_date,
      received_date,
      status,
      created_at,
      product:products (
        id,
        product_name,
        category,
        brand,
        barcode
      )
    `
    )
    .eq('store_id', user.store_id)
    .order('expiry_date', { ascending: true });

  if (error) {
    throw new ApiError(500, 'ALERTS_FETCH_FAILED', error.message);
  }

  return evaluateAlertItems(batches || [], {
    priority: query.priority || '',
    includeSafe: query.includeSafe === 'true',
    includeHandled: query.includeHandled === 'true',
    urgentDays,
    warningDays,
  });
}

export async function performAlertAction(reqDb, user, batchId, action) {
  if (!isValidUuid(batchId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid batch ID.');
  }
  if (!VALID_ALERT_ACTIONS.includes(action)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `Action must be one of: ${VALID_ALERT_ACTIONS.join(', ')}.`
    );
  }

  const { data: updated, error } = await reqDb
    .from('product_batches')
    .update({ status: action })
    .eq('id', batchId)
    .eq('store_id', user.store_id)
    .select('id, batch_number, status')
    .maybeSingle();

  if (error) throw new ApiError(500, 'ALERT_ACTION_FAILED', error.message);
  if (!updated) throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found.');

  return updated;
}
