import assert from 'node:assert/strict';
import test from 'node:test';
import { computeAnalyticsSnapshot } from '../services/analyticsService.js';
import { DEFAULT_EXPIRY_RULE } from '../services/expiryEngine.js';
import { toCsv } from '../utils/csvUtils.js';

test('computeAnalyticsSnapshot calculates real KPIs and chart buckets', () => {
  const ref = '2026-12-12';
  const snapshot = computeAnalyticsSnapshot({
    productsCount: 3,
    rules: [DEFAULT_EXPIRY_RULE],
    referenceDateStr: ref,
    batches: [
      {
        id: 'b1',
        product_id: 'p1',
        store_id: 's1',
        batch_number: 'B1',
        expiry_date: '2026-12-10',
        available_quantity: 4,
        status: 'expired',
        product: { category: 'Dairy & Eggs', unit_price: 50 },
        store: { code: 'SB-01', name: 'Smart Bazaar' },
      },
      {
        id: 'b2',
        product_id: 'p2',
        store_id: 's1',
        batch_number: 'B2',
        expiry_date: '2026-12-15',
        available_quantity: 10,
        status: 'critical',
        product: { category: 'Bakery', unit_price: 40 },
        store: { code: 'SB-01', name: 'Smart Bazaar' },
      },
      {
        id: 'b3',
        product_id: 'p3',
        store_id: 's2',
        batch_number: 'B3',
        expiry_date: '2027-01-20',
        available_quantity: 20,
        status: 'active',
        product: { category: 'Frozen Foods', unit_price: 100 },
        store: { code: 'MR-02', name: 'More Retail' },
      },
    ],
    wastageRecords: [
      {
        quantity_wasted: 3,
        estimated_loss: 150,
        recorded_at: '2026-12-11T10:00:00Z',
      },
    ],
  });

  assert.equal(snapshot.kpis.totalProducts, 3);
  assert.equal(snapshot.kpis.totalActiveBatches, 2);
  assert.equal(snapshot.kpis.totalInventoryUnits, 30);
  assert.equal(snapshot.kpis.expiringWithin7DaysBatches, 1);
  assert.equal(snapshot.kpis.expiredUnits, 4);
  assert.equal(snapshot.kpis.nearExpiryValue, 400);
  assert.equal(snapshot.kpis.recordedWastageUnits, 3);
  assert.equal(snapshot.kpis.recordedWastageLoss, 150);
  assert.equal(snapshot.charts.storeComparison.length, 2);
  assert.equal(snapshot.charts.wastageTrends[0].date, '2026-12-11');
});

test('toCsv escapes commas, quotes, and neutralizes formula injection', () => {
  const csv = toCsv(
    [
      { key: 'name', label: 'Product' },
      { key: 'notes', label: 'Notes' },
    ],
    [{ name: 'Milk, 1L', notes: '=SUM(A1:A2)' }]
  );

  assert.equal(csv, 'Product,Notes\r\n"Milk, 1L",\'=SUM(A1:A2)');
});
