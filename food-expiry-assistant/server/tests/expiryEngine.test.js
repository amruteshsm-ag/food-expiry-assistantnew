import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFefoQueues,
  calculateDaysRemaining,
  classifyBatchExpiry,
  DEFAULT_EXPIRY_RULE,
  resolveApplicableRule,
} from '../services/expiryEngine.js';

test('calculateDaysRemaining computes exact UTC day differences', () => {
  assert.equal(calculateDaysRemaining('2026-12-10', '2026-12-12'), -2);
  assert.equal(calculateDaysRemaining('2026-12-12', '2026-12-12'), 0);
  assert.equal(calculateDaysRemaining('2026-12-15', '2026-12-12'), 3);
  assert.equal(calculateDaysRemaining('2026-12-20', '2026-12-12'), 8);
});

test('resolveApplicableRule respects Store+Category > Store > Global+Category > Global precedence', () => {
  const rules = [
    { store_id: null, category: null, critical_max_days: 0, high_max_days: 3, medium_max_days: 7, low_max_days: 15 },
    { store_id: null, category: 'Dairy & Eggs', critical_max_days: 0, high_max_days: 2, medium_max_days: 5, low_max_days: 10 },
    { store_id: 'store-1', category: null, critical_max_days: 1, high_max_days: 4, medium_max_days: 8, low_max_days: 14 },
    { store_id: 'store-1', category: 'Dairy & Eggs', critical_max_days: 1, high_max_days: 2, medium_max_days: 4, low_max_days: 7 },
  ];

  const r1 = resolveApplicableRule(rules, 'store-1', 'Dairy & Eggs');
  assert.equal(r1.medium_max_days, 4);

  const r2 = resolveApplicableRule(rules, 'store-1', 'Bakery');
  assert.equal(r2.medium_max_days, 8);

  const r3 = resolveApplicableRule(rules, 'store-2', 'dairy & eggs');
  assert.equal(r3.medium_max_days, 5);

  const r4 = resolveApplicableRule(rules, 'store-2', 'Snacks');
  assert.equal(r4.medium_max_days, 7);
});

test('classifyBatchExpiry assigns 5 priority tiers and marks expired batches unsellable', () => {
  const ref = '2026-12-12';
  const base = {
    id: 'b1',
    product_id: 'p1',
    available_quantity: 10,
    status: 'active',
    product: { unit_price: 50 },
  };

  const expired = classifyBatchExpiry({ ...base, expiry_date: '2026-12-11' }, DEFAULT_EXPIRY_RULE, ref);
  assert.equal(expired.priority, 'critical');
  assert.equal(expired.is_expired, true);
  assert.equal(expired.is_sellable, false);

  const today = classifyBatchExpiry({ ...base, expiry_date: '2026-12-12' }, DEFAULT_EXPIRY_RULE, ref);
  assert.equal(today.priority, 'critical');
  assert.equal(today.is_expired, false);
  assert.equal(today.is_sellable, true);

  const high = classifyBatchExpiry({ ...base, expiry_date: '2026-12-15' }, DEFAULT_EXPIRY_RULE, ref);
  assert.equal(high.priority, 'high');

  const medium = classifyBatchExpiry({ ...base, expiry_date: '2026-12-19' }, DEFAULT_EXPIRY_RULE, ref);
  assert.equal(medium.priority, 'medium');

  const low = classifyBatchExpiry({ ...base, expiry_date: '2026-12-27' }, DEFAULT_EXPIRY_RULE, ref);
  assert.equal(low.priority, 'low');

  const normal = classifyBatchExpiry({ ...base, expiry_date: '2027-01-10' }, DEFAULT_EXPIRY_RULE, ref);
  assert.equal(normal.priority, 'normal');
});

test('buildFefoQueues ranks sellable batches by earliest expiry per product and separates expired stock', () => {
  const ref = '2026-12-12';
  const rawBatches = [
    {
      id: 'b-later',
      product_id: 'prod-milk',
      batch_number: 'B-02',
      expiry_date: '2026-12-20',
      date_received: '2026-12-10',
      available_quantity: 30,
      status: 'active',
      product: { unit_price: 60 },
    },
    {
      id: 'b-expired',
      product_id: 'prod-milk',
      batch_number: 'B-00',
      expiry_date: '2026-12-10',
      date_received: '2026-12-01',
      available_quantity: 5,
      status: 'expired',
      product: { unit_price: 60 },
    },
    {
      id: 'b-soonest',
      product_id: 'prod-milk',
      batch_number: 'B-01',
      expiry_date: '2026-12-14',
      date_received: '2026-12-05',
      available_quantity: 12,
      status: 'active',
      product: { unit_price: 60 },
    },
  ];

  const classified = rawBatches.map((b) =>
    classifyBatchExpiry(b, DEFAULT_EXPIRY_RULE, ref)
  );
  const { fefoQueue, expiredBatches, summary } = buildFefoQueues(classified);

  assert.equal(fefoQueue.length, 2);
  assert.equal(fefoQueue[0].id, 'b-soonest');
  assert.equal(fefoQueue[0].fefo_rank, 1);
  assert.equal(fefoQueue[0].is_rotate_first, true);
  assert.equal(fefoQueue[1].id, 'b-later');
  assert.equal(fefoQueue[1].fefo_rank, 2);
  assert.equal(fefoQueue[1].is_rotate_first, false);

  assert.equal(expiredBatches.length, 1);
  assert.equal(expiredBatches[0].id, 'b-expired');
  assert.equal(summary.expired_units, 5);
  assert.equal(summary.expired_value, 300);
  assert.equal(summary.total_sellable_units, 42);
});
