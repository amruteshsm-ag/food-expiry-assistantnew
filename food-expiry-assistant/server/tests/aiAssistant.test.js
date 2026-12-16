import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStoreSnapshot,
  detectQuestionIntent,
  formatGroundedAnswer,
} from '../services/aiAssistantService.js';

test('detectQuestionIntent routes supermarket questions accurately', () => {
  assert.equal(detectQuestionIntent('Which products expire tomorrow?'), 'expiring_tomorrow');
  assert.equal(detectQuestionIntent('Which products expire this week?'), 'expiring_this_week');
  assert.equal(detectQuestionIntent('Show expired products.'), 'expired_products');
  assert.equal(detectQuestionIntent('Which products need immediate attention?'), 'immediate_attention');
  assert.equal(detectQuestionIntent('How many products are at risk?'), 'at_risk_count');
  assert.equal(detectQuestionIntent("Give me today's expiry summary."), 'today_summary');
});

test('buildStoreSnapshot & formatGroundedAnswer use exact quantities and units', () => {
  const ref = '2026-12-16';
  const snapshot = buildStoreSnapshot(
    [
      {
        id: '1',
        product_id: 'p1',
        batch_number: 'B-1',
        quantity: 6,
        quantity_unit: 'L',
        expiry_date: '2026-12-15',
        status: 'active',
        product: { product_name: 'Nandini Milk' },
      },
      {
        id: '2',
        product_id: 'p2',
        batch_number: 'B-2',
        quantity: 2.5,
        quantity_unit: 'kg',
        expiry_date: '2026-12-17',
        status: 'active',
        product: { product_name: 'Paneer' },
      },
    ],
    ref
  );

  assert.equal(snapshot.counts.expiredBatches, 1);
  assert.equal(snapshot.counts.expiringTomorrowBatches, 1);
  assert.equal(snapshot.counts.atRiskProductsCount, 2);

  const tomorrowReply = formatGroundedAnswer('expiring_tomorrow', snapshot);
  assert.match(tomorrowReply, /Paneer: 2\.5 kg/);

  const expiredReply = formatGroundedAnswer('expired_products', snapshot);
  assert.match(expiredReply, /Nandini Milk: 6 L/);
});
