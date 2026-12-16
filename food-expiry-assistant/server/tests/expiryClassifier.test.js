import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDashboardSummary } from '../services/dashboardService.js';
import {
  annotateBatchesWithFefo,
  calculateRemainingDays,
  classifyBatchExpiry,
} from '../services/expiryClassifier.js';

test('classifyBatchExpiry assigns Expired, Urgent, Warning, and Safe accurately', () => {
  const ref = '2026-12-16';
  assert.equal(calculateRemainingDays('2026-12-15', ref), -1);

  const expired = classifyBatchExpiry({ expiry_date: '2026-12-15', quantity: 5, quantity_unit: 'kg', status: 'active' }, undefined, ref);
  assert.equal(expired.priority, 'Expired');
  assert.equal(expired.is_sellable, false);

  const urgent = classifyBatchExpiry({ expiry_date: '2026-12-18', quantity: 2.5, quantity_unit: 'kg', status: 'active' }, undefined, ref);
  assert.equal(urgent.priority, 'Urgent');
  assert.equal(urgent.is_sellable, true);

  const warning = classifyBatchExpiry({ expiry_date: '2026-12-22', quantity: 5, quantity_unit: 'L', status: 'active' }, undefined, ref);
  assert.equal(warning.priority, 'Warning');

  const safe = classifyBatchExpiry({ expiry_date: '2026-12-30', quantity: 5, quantity_unit: 'pcs', status: 'active' }, undefined, ref);
  assert.equal(safe.priority, 'Safe');
});

test('annotateBatchesWithFefo ranks sellable batches by earliest expiry and skips expired', () => {
  const ref = '2026-12-16';
  const ranked = annotateBatchesWithFefo(
    [
      { id: 'b-later', product_id: 'p1', expiry_date: '2026-12-25', quantity: 10, quantity_unit: 'L', status: 'active' },
      { id: 'b-expired', product_id: 'p1', expiry_date: '2026-12-14', quantity: 4, quantity_unit: 'L', status: 'active' },
      { id: 'b-soonest', product_id: 'p1', expiry_date: '2026-12-18', quantity: 6, quantity_unit: 'L', status: 'active' },
    ],
    undefined,
    ref
  );

  assert.equal(ranked[0].id, 'b-expired');
  assert.equal(ranked[0].is_sellable, false);
  assert.equal(ranked[0].fefo_rank, null);

  assert.equal(ranked[1].id, 'b-soonest');
  assert.equal(ranked[1].fefo_rank, 1);
  assert.equal(ranked[1].is_rotate_first, true);

  assert.equal(ranked[2].id, 'b-later');
  assert.equal(ranked[2].fefo_rank, 2);
  assert.equal(ranked[2].is_rotate_first, false);
});

test('buildDashboardSummary counts essential dashboard totals and chart buckets', () => {
  const ref = '2026-12-16';
  const summary = buildDashboardSummary(
    4,
    [
      { id: '1', expiry_date: '2026-12-15', quantity: 4, status: 'active', created_at: '2026-12-10' },
      { id: '2', expiry_date: '2026-12-18', quantity: 10, status: 'active', created_at: '2026-12-12' },
      { id: '3', expiry_date: '2026-12-21', quantity: 8, status: 'active', created_at: '2026-12-14' },
      { id: '4', expiry_date: '2027-01-05', quantity: 20, status: 'active', created_at: '2026-12-15' },
      { id: '5', expiry_date: '2026-12-15', quantity: 5, status: 'removed', created_at: '2026-12-01' },
    ],
    ref
  );

  assert.equal(summary.counts.totalProducts, 4);
  assert.equal(summary.counts.expired, 1);
  assert.equal(summary.counts.expiringSoon, 2);
  assert.equal(summary.counts.immediateAttention, 2);
  assert.equal(summary.chartData[0].batches, 1);
  assert.equal(summary.chartData[1].batches, 1);
  assert.equal(summary.chartData[2].batches, 1);
  assert.equal(summary.chartData[3].batches, 1);
});
