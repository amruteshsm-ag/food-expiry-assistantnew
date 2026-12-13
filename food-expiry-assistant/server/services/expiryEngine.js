export const DEFAULT_EXPIRY_RULE = {
  critical_max_days: 0,
  high_max_days: 3,
  medium_max_days: 7,
  low_max_days: 15,
};

export const PRIORITY_ORDER = {
  critical: 1,
  high: 2,
  medium: 3,
  low: 4,
  normal: 5,
};

export function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Computes whole-day difference (expiryDate - referenceDate) in UTC.
 */
export function calculateDaysRemaining(expiryDateStr, referenceDateStr = getTodayIsoDate()) {
  const refMs = new Date(`${referenceDateStr}T00:00:00Z`).getTime();
  const expMs = new Date(`${expiryDateStr}T00:00:00Z`).getTime();
  return Math.round((expMs - refMs) / (1000 * 60 * 60 * 24));
}

/**
 * Resolves the most specific threshold rule for a store & category:
 * 1. Store + Category
 * 2. Store Default (category = null)
 * 3. Global Category (store_id = null)
 * 4. Global Default (store_id = null, category = null)
 * 5. Built-in DEFAULT_EXPIRY_RULE
 */
export function resolveApplicableRule(rules = [], storeId = null, category = null) {
  const normCategory = category ? String(category).trim().toLowerCase() : null;

  const storeCategoryRule =
    storeId && normCategory
      ? rules.find(
          (r) =>
            r.store_id === storeId &&
            r.category &&
            r.category.trim().toLowerCase() === normCategory
        )
      : null;
  if (storeCategoryRule) return storeCategoryRule;

  const storeDefaultRule = storeId
    ? rules.find((r) => r.store_id === storeId && !r.category)
    : null;
  if (storeDefaultRule) return storeDefaultRule;

  const globalCategoryRule = normCategory
    ? rules.find(
        (r) =>
          !r.store_id &&
          r.category &&
          r.category.trim().toLowerCase() === normCategory
      )
    : null;
  if (globalCategoryRule) return globalCategoryRule;

  const globalDefaultRule = rules.find((r) => !r.store_id && !r.category);
  return globalDefaultRule || DEFAULT_EXPIRY_RULE;
}

/**
 * Classifies a batch's shelf-life priority based on its expiry date and rule.
 * Note: This evaluates printed shelf-life thresholds; it does not predict physical spoilage.
 */
export function classifyBatchExpiry(
  batch,
  rule = DEFAULT_EXPIRY_RULE,
  referenceDateStr = getTodayIsoDate()
) {
  const daysRemaining = calculateDaysRemaining(batch.expiry_date, referenceDateStr);
  const isExpired = daysRemaining < 0 || batch.status === 'expired';
  const isDisposed = batch.status === 'disposed';
  const isQuarantined = batch.status === 'quarantined';
  const isDepleted = batch.available_quantity <= 0 || batch.status === 'depleted';

  const isSellable =
    !isExpired && !isDisposed && !isQuarantined && !isDepleted;

  let priority = 'normal';
  let recommendedAction = 'Maintain standard FEFO shelf rotation.';
  let suggestedStatus = 'active';

  if (isDisposed) {
    priority = 'normal';
    recommendedAction = 'Already disposed.';
    suggestedStatus = 'disposed';
  } else if (isDepleted) {
    priority = 'normal';
    recommendedAction = 'Batch depleted.';
    suggestedStatus = isExpired ? 'expired' : 'depleted';
  } else if (daysRemaining < 0) {
    priority = 'critical';
    recommendedAction =
      'Expired — remove from sales floor immediately and record disposal/wastage.';
    suggestedStatus = 'expired';
  } else if (daysRemaining <= rule.critical_max_days) {
    priority = 'critical';
    recommendedAction =
      'Expires today or immediate review required — inspect condition and clear or pull from shelf.';
    suggestedStatus = 'critical';
  } else if (daysRemaining <= rule.high_max_days) {
    priority = 'high';
    recommendedAction =
      'High priority — move to front of shelf (FEFO) or apply clearance markdown.';
    suggestedStatus = 'critical';
  } else if (daysRemaining <= rule.medium_max_days) {
    priority = 'medium';
    recommendedAction =
      'Medium priority — prioritise in store replenishment and monitor daily sell-through.';
    suggestedStatus = 'near_expiry';
  } else if (daysRemaining <= rule.low_max_days) {
    priority = 'low';
    recommendedAction =
      'Low priority — ensure older batches are picked ahead of newer stock.';
    suggestedStatus = 'active';
  }

  const unitPrice = Number(batch.product?.unit_price ?? 0);
  const stockValue = Number((batch.available_quantity * unitPrice).toFixed(2));

  return {
    ...batch,
    days_remaining: daysRemaining,
    is_expired: isExpired,
    is_sellable: isSellable,
    priority,
    recommended_action: recommendedAction,
    suggested_status: isQuarantined ? 'quarantined' : suggestedStatus,
    stock_value: stockValue,
    rule_applied: {
      critical_max_days: rule.critical_max_days,
      high_max_days: rule.high_max_days,
      medium_max_days: rule.medium_max_days,
      low_max_days: rule.low_max_days,
      scope: rule.store_id
        ? rule.category
          ? 'store_category'
          : 'store_default'
        : rule.category
          ? 'global_category'
          : 'global_default',
    },
  };
}

/**
 * Separates sellable batches (sorted in FEFO order with per-product rank)
 * from expired batches (never sellable).
 */
export function buildFefoQueues(classifiedBatches = []) {
  const sellable = classifiedBatches
    .filter((b) => b.is_sellable)
    .sort((a, b) => {
      if (a.expiry_date !== b.expiry_date) {
        return a.expiry_date.localeCompare(b.expiry_date);
      }
      if ((a.date_received || '') !== (b.date_received || '')) {
        return (a.date_received || '').localeCompare(b.date_received || '');
      }
      return (a.batch_number || '').localeCompare(b.batch_number || '');
    });

  const productRankCounter = new Map();
  const fefoQueue = sellable.map((batch) => {
    const nextRank = (productRankCounter.get(batch.product_id) || 0) + 1;
    productRankCounter.set(batch.product_id, nextRank);
    return {
      ...batch,
      fefo_rank: nextRank,
      is_rotate_first: nextRank === 1,
    };
  });

  const expiredBatches = classifiedBatches
    .filter(
      (b) =>
        b.is_expired &&
        b.status !== 'disposed' &&
        b.available_quantity > 0
    )
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));

  const summary = {
    total_sellable_batches: fefoQueue.length,
    total_sellable_units: 0,
    expired_batches_count: expiredBatches.length,
    expired_units: 0,
    expired_value: 0,
    near_expiry_value: 0,
    by_priority: {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      normal: 0,
    },
  };

  for (const b of fefoQueue) {
    summary.total_sellable_units += b.available_quantity;
    summary.by_priority[b.priority] = (summary.by_priority[b.priority] || 0) + 1;
    if (['critical', 'high', 'medium'].includes(b.priority)) {
      summary.near_expiry_value += b.stock_value;
    }
  }

  for (const b of expiredBatches) {
    summary.expired_units += b.available_quantity;
    summary.expired_value += b.stock_value;
  }

  summary.expired_value = Number(summary.expired_value.toFixed(2));
  summary.near_expiry_value = Number(summary.near_expiry_value.toFixed(2));

  return {
    fefoQueue,
    expiredBatches,
    summary,
  };
}
