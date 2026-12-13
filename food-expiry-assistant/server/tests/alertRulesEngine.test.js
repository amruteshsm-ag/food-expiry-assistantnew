import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAlertCandidateForBatch,
  buildQuantityChangeAlertCandidate,
} from '../services/alertRulesEngine.js';

test('buildAlertCandidateForBatch creates expired alert with stable dedupe key', () => {
  const alert = buildAlertCandidateForBatch({
    id: 'batch-1',
    batch_number: 'B-001',
    expiry_date: '2026-12-10',
    days_remaining: -2,
    available_quantity: 8,
    status: 'expired',
    is_expired: true,
    priority: 'critical',
    is_date_verified: true,
    product: { name: 'Nandini Milk', unit: 'pack' },
  });

  assert.equal(alert.alert_type, 'expired');
  assert.equal(alert.priority, 'critical');
  assert.equal(alert.dedupe_key, 'batch-1:expired');
});

test('buildAlertCandidateForBatch creates approaching_expiry for high/medium/low and null for normal', () => {
  const highAlert = buildAlertCandidateForBatch({
    id: 'batch-2',
    batch_number: 'B-002',
    expiry_date: '2026-12-14',
    days_remaining: 2,
    available_quantity: 12,
    status: 'critical',
    is_expired: false,
    priority: 'high',
    is_date_verified: true,
    product: { name: 'Whole Wheat Bread', unit: 'pack' },
  });
  assert.equal(highAlert.alert_type, 'approaching_expiry');
  assert.equal(highAlert.priority, 'high');
  assert.equal(highAlert.dedupe_key, 'batch-2:approaching_expiry:high');

  const normalAlert = buildAlertCandidateForBatch({
    id: 'batch-3',
    batch_number: 'B-003',
    expiry_date: '2027-02-01',
    days_remaining: 50,
    available_quantity: 40,
    status: 'active',
    is_expired: false,
    priority: 'normal',
    is_date_verified: true,
    product: { name: 'Frozen Fries', unit: 'pack' },
  });
  assert.equal(normalAlert, null);
});

test('buildAlertCandidateForBatch returns null for disposed or empty batches', () => {
  const emptyAlert = buildAlertCandidateForBatch({
    id: 'batch-4',
    batch_number: 'B-004',
    expiry_date: '2026-12-10',
    days_remaining: -2,
    available_quantity: 0,
    status: 'disposed',
    is_expired: true,
    priority: 'critical',
    product: { name: 'Curd', unit: 'cup' },
  });
  assert.equal(emptyAlert, null);
});

test('buildQuantityChangeAlertCandidate triggers for at-risk or depleted batches', () => {
  const qtyAlert = buildQuantityChangeAlertCandidate({
    classifiedBatch: {
      id: 'batch-5',
      batch_number: 'B-005',
      is_expired: false,
      priority: 'high',
      product: { name: 'Greek Yogurt' },
    },
    previousQty: 20,
    newQty: 6,
    movementType: 'sold',
    dateKey: '2026-12-12',
  });

  assert.equal(qtyAlert.alert_type, 'quantity_changed');
  assert.equal(qtyAlert.priority, 'high');
  assert.equal(qtyAlert.dedupe_key, 'batch-5:qty:2026-12-12:sold:6');
});
