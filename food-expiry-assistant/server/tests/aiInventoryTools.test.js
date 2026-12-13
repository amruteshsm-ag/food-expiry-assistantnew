import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeInventoryIntelligence,
  extractDaysHorizon,
  selectToolsForQuestion,
} from '../services/aiInventoryTools.js';
import { classifyBatchExpiry, DEFAULT_EXPIRY_RULE } from '../services/expiryEngine.js';

test('extractDaysHorizon parses day windows and clamps safely', () => {
  assert.equal(extractDaysHorizon('Which products expire in the next 7 days?'), 7);
  assert.equal(extractDaysHorizon('Expiring within 3 days'), 3);
  assert.equal(extractDaysHorizon('What expires soon?', 7), 7);
});

test('selectToolsForQuestion routes retail questions to expected safe tools', () => {
  const q1 = selectToolsForQuestion('Which products will expire within the next 7 days?');
  assert.ok(q1.tools.includes('expiring_within_days'));
  assert.equal(q1.days, 7);

  const q2 = selectToolsForQuestion('Compare near-expiry stock between two branches');
  assert.ok(q2.tools.includes('branch_comparison'));

  const q3 = selectToolsForQuestion('Which batches should be rotated first?');
  assert.ok(q3.tools.includes('fefo_priority'));
});

test('computeInventoryIntelligence aggregates real values without inventing totals', () => {
  const ref = '2026-12-12';
  const raw = [
    {
      id: 'b1',
      product_id: 'p1',
      store_id: 's1',
      batch_number: 'B-1',
      expiry_date: '2026-12-10',
      available_quantity: 5,
      status: 'expired',
      product: { name: 'Milk', category: 'Dairy & Eggs', unit: 'pack', unit_price: 60 },
      store: { code: 'SB-01', name: 'Smart Bazaar' },
    },
    {
      id: 'b2',
      product_id: 'p1',
      store_id: 's1',
      batch_number: 'B-2',
      expiry_date: '2026-12-14',
      available_quantity: 10,
      status: 'critical',
      product: { name: 'Milk', category: 'Dairy & Eggs', unit: 'pack', unit_price: 60 },
      store: { code: 'SB-01', name: 'Smart Bazaar' },
    },
    {
      id: 'b3',
      product_id: 'p2',
      store_id: 's1',
      batch_number: 'B-3',
      expiry_date: '2026-12-18',
      available_quantity: 8,
      status: 'near_expiry',
      product: { name: 'Bread', category: 'Bakery', unit: 'pack', unit_price: 50 },
      store: { code: 'SB-01', name: 'Smart Bazaar' },
    },
  ];

  const classified = raw.map((b) => classifyBatchExpiry(b, DEFAULT_EXPIRY_RULE, ref));
  const intel = computeInventoryIntelligence(classified, 7);

  assert.equal(intel.expiredBatches.length, 1);
  assert.equal(intel.summary.expired_units, 5);
  assert.equal(intel.summary.expired_value, 300);

  assert.equal(intel.expiringWithinDays.length, 2);
  assert.equal(intel.summary.expiring_within_horizon_units, 18);
  assert.equal(intel.summary.expiring_within_horizon_value, 1000);

  assert.equal(intel.categoryBreakdown[0].category, 'Dairy & Eggs');
  assert.equal(intel.categoryBreakdown[0].near_expiry_units, 10);
});
