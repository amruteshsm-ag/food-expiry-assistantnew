export const DEFAULT_EXPIRY_THRESHOLDS = {
  urgentMaxDays: 3,
  warningMaxDays: 7,
};

export function getTodayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Returns remaining whole days until expiry (negative means already expired).
 */
export function calculateRemainingDays(expiryDateStr, referenceDateStr = getTodayIsoDate()) {
  const refMs = new Date(`${referenceDateStr}T00:00:00Z`).getTime();
  const expMs = new Date(`${expiryDateStr}T00:00:00Z`).getTime();
  return Math.round((expMs - refMs) / (1000 * 60 * 60 * 24));
}

/**
 * Classifies a batch into the 4 simple retail priorities:
 * - Expired: Expiry date has passed (< 0 days)
 * - Urgent: Expires within 0-3 days
 * - Warning: Expires within 4-7 days
 * - Safe: More than 7 days remaining
 */
export function classifyBatchExpiry(
  batch,
  thresholds = DEFAULT_EXPIRY_THRESHOLDS,
  referenceDateStr = getTodayIsoDate()
) {
  const urgentMaxDays = thresholds?.urgentMaxDays ?? 3;
  const warningMaxDays = thresholds?.warningMaxDays ?? 7;

  const qty = Number(batch.quantity || 0);
  const unit = batch.quantity_unit || 'pcs';
  const remainingDays = calculateRemainingDays(batch.expiry_date, referenceDateStr);
  const isRemoved = batch.status === 'removed' || batch.status === 'wasted';
  const isExpired = remainingDays < 0;
  const isSellable = !isExpired && !isRemoved && qty > 0;

  let priority = 'Safe';
  if (isExpired) {
    priority = 'Expired';
  } else if (remainingDays <= urgentMaxDays) {
    priority = 'Urgent';
  } else if (remainingDays <= warningMaxDays) {
    priority = 'Warning';
  }

  return {
    ...batch,
    quantity: qty,
    quantity_unit: unit,
    remaining_days: remainingDays,
    is_expired: isExpired,
    is_sellable: isSellable,
    priority,
  };
}

/**
 * Sorts batches by earliest expiry date first (FEFO) and assigns per-product
 * rotation rank (`fefo_rank = 1` means Rotate First) only to sellable batches.
 */
export function annotateBatchesWithFefo(
  batches = [],
  thresholds = DEFAULT_EXPIRY_THRESHOLDS,
  referenceDateStr = getTodayIsoDate()
) {
  const classified = batches
    .map((b) => classifyBatchExpiry(b, thresholds, referenceDateStr))
    .sort((a, b) => {
      if (a.expiry_date !== b.expiry_date) {
        return a.expiry_date.localeCompare(b.expiry_date);
      }
      return String(a.received_date || '').localeCompare(String(b.received_date || ''));
    });

  const productRank = new Map();
  return classified.map((b) => {
    if (!b.is_sellable) {
      return {
        ...b,
        fefo_rank: null,
        is_rotate_first: false,
      };
    }
    const nextRank = (productRank.get(b.product_id) || 0) + 1;
    productRank.set(b.product_id, nextRank);
    return {
      ...b,
      fefo_rank: nextRank,
      is_rotate_first: nextRank === 1,
    };
  });
}
