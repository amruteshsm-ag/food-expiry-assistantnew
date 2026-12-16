import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatQuantityWithUnit,
  generateBatchNumber,
  generateSku,
  summarizeUnitTotals,
} from '../services/inventoryService.js';
import {
  assertValidQuantityUnit,
  parsePositiveNumber,
} from '../utils/validators.js';

test('generateSku creates readable category and name prefix', () => {
  const sku = generateSku('Nandini Milk 1L', 'Dairy');
  assert.match(sku, /^DAI-NAND-\d{4}$/);
});

test('generateBatchNumber encodes expiry date cleanly', () => {
  const batchNo = generateBatchNumber('2026-12-25');
  assert.match(batchNo, /^B-261225-\d{3}$/);
});

test('parsePositiveNumber supports decimals and rejects zero or negative', () => {
  assert.equal(parsePositiveNumber('2.5', 'Quantity'), 2.5);
  assert.equal(parsePositiveNumber('1.50', 'Quantity'), 1.5);
  assert.equal(parsePositiveNumber(25, 'Quantity'), 25);
  assert.throws(() => parsePositiveNumber('0', 'Quantity'));
  assert.throws(() => parsePositiveNumber('-1.5', 'Quantity'));
});

test('assertValidQuantityUnit validates all 9 retail measurement units', () => {
  for (const unit of ['kg', 'g', 'L', 'ml', 'pcs', 'packets', 'boxes', 'bottles', 'dozens']) {
    assert.equal(assertValidQuantityUnit(unit), unit);
  }
  assert.throws(() => assertValidQuantityUnit(''));
  assert.throws(() => assertValidQuantityUnit('tons'));
});

test('formatQuantityWithUnit and summarizeUnitTotals display units cleanly', () => {
  assert.equal(formatQuantityWithUnit(25, 'kg'), '25 kg');
  assert.equal(formatQuantityWithUnit(2.5, 'kg'), '2.5 kg');
  assert.equal(
    summarizeUnitTotals([
      { quantity: 1.5, quantity_unit: 'L' },
      { quantity: 3.5, quantity_unit: 'L' },
    ]),
    '5 L'
  );
  assert.equal(
    summarizeUnitTotals([
      { quantity: 2.5, quantity_unit: 'kg' },
      { quantity: 10, quantity_unit: 'packets' },
    ]),
    '2.5 kg + 10 packets'
  );
});
