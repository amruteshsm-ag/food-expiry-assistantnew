import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateAlertItems } from '../services/alertService.js';

test('evaluateAlertItems classifies alerts, assigns FEFO #1, and respects thresholds', () => {
  const ref = '2026-12-16';
  const batches = [
    { id: '1', product_id: 'p1', expiry_date: '2026-12-15', quantity: 6, quantity_unit: 'L', status: 'active' },
    { id: '2', product_id: 'p1', expiry_date: '2026-12-18', quantity: 12, quantity_unit: 'L', status: 'active' },
    { id: '3', product_id: 'p2', expiry_date: '2026-12-21', quantity: 2.5, quantity_unit: 'kg', status: 'active' },
    { id: '4', product_id: 'p2', expiry_date: '2027-01-10', quantity: 10, quantity_unit: 'kg', status: 'active' },
    { id: '5', product_id: 'p3', expiry_date: '2026-12-14', quantity: 3, quantity_unit: 'pcs', status: 'wasted' },
  ];

  const res = evaluateAlertItems(batches, { referenceDateStr: ref });

  assert.equal(res.summary.expired, 1);
  assert.equal(res.summary.urgent, 1);
  assert.equal(res.summary.warning, 1);
  assert.equal(res.summary.safe, 1);

  // Default excludes Safe and Handled (wasted)
  assert.equal(res.items.length, 3);
  assert.equal(res.items[0].priority, 'Expired');
  assert.equal(res.items[0].is_sellable, false);
  assert.equal(res.items[1].is_rotate_first, true);
  assert.match(res.items[1].recommended_action, /FEFO #1/);

  // Handled view shows wasted/removed items
  const handled = evaluateAlertItems(batches, { includeHandled: true, referenceDateStr: ref });
  assert.equal(handled.items.length, 1);
  assert.equal(handled.items[0].id, '5');
});
