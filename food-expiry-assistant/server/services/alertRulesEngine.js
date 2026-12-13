/**
 * Pure alert-evaluation helpers for generating deduplicated retail expiry alerts.
 */

export function buildAlertCandidateForBatch(classifiedBatch) {
  const productName = classifiedBatch.product?.name || 'Unknown Product';
  const unit = classifiedBatch.product?.unit || 'units';
  const qty = classifiedBatch.available_quantity ?? 0;

  if (classifiedBatch.status === 'disposed' || qty <= 0) {
    return null;
  }

  if (classifiedBatch.is_expired) {
    return {
      alert_type: 'expired',
      priority: 'critical',
      title: `Expired: ${productName} (${classifiedBatch.batch_number})`,
      message: `${qty} ${unit} in batch ${classifiedBatch.batch_number} expired on ${classifiedBatch.expiry_date}.`,
      recommended_action:
        'Remove from sales floor immediately, quarantine stock, and record disposal/wastage.',
      dedupe_key: `${classifiedBatch.id}:expired`,
    };
  }

  if (classifiedBatch.priority === 'critical') {
    return {
      alert_type: 'critical_batch',
      priority: 'critical',
      title: `Critical Expiry Today: ${productName} (${classifiedBatch.batch_number})`,
      message: `${qty} ${unit} expires on ${classifiedBatch.expiry_date} (${classifiedBatch.days_remaining}d remaining).`,
      recommended_action:
        'Perform immediate shelf inspection; apply final clearance markdown or pull at close of business.',
      dedupe_key: `${classifiedBatch.id}:critical_batch`,
    };
  }

  if (
    classifiedBatch.status === 'quarantined' ||
    (classifiedBatch.is_date_verified === false &&
      ['high', 'medium'].includes(classifiedBatch.priority))
  ) {
    const priority =
      classifiedBatch.priority === 'normal' ? 'medium' : classifiedBatch.priority;
    return {
      alert_type: 'review_required',
      priority,
      title: `Review Required: ${productName} (${classifiedBatch.batch_number})`,
      message: `Batch ${classifiedBatch.batch_number} (${qty} ${unit}, exp ${classifiedBatch.expiry_date}) requires staff verification.`,
      recommended_action:
        classifiedBatch.status === 'quarantined'
          ? 'Inspect quarantined stock and decide whether to release or dispose.'
          : 'Confirm the printed expiry date on the physical package.',
      dedupe_key: `${classifiedBatch.id}:review_required`,
    };
  }

  if (['high', 'medium', 'low'].includes(classifiedBatch.priority)) {
    return {
      alert_type: 'approaching_expiry',
      priority: classifiedBatch.priority,
      title: `Approaching Expiry (${classifiedBatch.days_remaining}d): ${productName}`,
      message: `Batch ${classifiedBatch.batch_number} has ${qty} ${unit} expiring on ${classifiedBatch.expiry_date}.`,
      recommended_action:
        classifiedBatch.recommended_action ||
        'Move batch to front of shelf (FEFO) and monitor daily sell-through.',
      dedupe_key: `${classifiedBatch.id}:approaching_expiry:${classifiedBatch.priority}`,
    };
  }

  return null;
}

export function buildQuantityChangeAlertCandidate({
  classifiedBatch,
  previousQty,
  newQty,
  movementType,
  dateKey = new Date().toISOString().slice(0, 10),
}) {
  if (!classifiedBatch || previousQty === newQty) return null;

  // Raise quantity-change alerts when stock is near-expiry/critical/expired
  // or when a significant deduction (>50% or depletion) occurs.
  const isAtRisk =
    classifiedBatch.is_expired ||
    ['critical', 'high', 'medium'].includes(classifiedBatch.priority);
  const isDepleted = newQty === 0;
  const isLargeDrop = previousQty > 0 && previousQty - newQty >= Math.ceil(previousQty * 0.5);

  if (!isAtRisk && !isDepleted && !isLargeDrop) {
    return null;
  }

  const productName = classifiedBatch.product?.name || 'Product';
  const priority = classifiedBatch.is_expired
    ? 'critical'
    : ['critical', 'high'].includes(classifiedBatch.priority)
      ? classifiedBatch.priority
      : 'low';

  return {
    alert_type: 'quantity_changed',
    priority,
    title: `Stock ${movementType}: ${productName} (${classifiedBatch.batch_number})`,
    message: `Batch quantity changed from ${previousQty} to ${newQty} (${movementType}).`,
    recommended_action: isDepleted
      ? 'Confirm next FEFO batch is moved forward on display.'
      : 'Verify remaining shelf stock and FEFO rotation.',
    dedupe_key: `${classifiedBatch.id}:qty:${dateKey}:${movementType}:${newQty}`,
  };
}
