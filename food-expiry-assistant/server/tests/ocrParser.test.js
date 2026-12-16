import assert from 'node:assert/strict';
import test from 'node:test';
import { hasValidImageSignature } from '../middleware/uploadMiddleware.js';
import { parseOcrProductLabel } from '../services/ocrParser.js';

test('parseOcrProductLabel extracts known product name, expiry date, and batch', () => {
  const sample = `
    Nandini GoodLife Toned Milk 1L
    B.NO: BMLK99
    MFG: 10/11/2026
    EXP: 10/02/2027
  `;
  const result = parseOcrProductLabel(sample, 89, [
    { id: 'p1', product_name: 'Nandini GoodLife Toned Milk 1L', category: 'Dairy' },
  ]);

  assert.equal(result.productName, 'Nandini GoodLife Toned Milk 1L');
  assert.equal(result.matchedProduct?.id, 'p1');
  assert.equal(result.expiryDate, '2027-02-10');
  assert.equal(result.batchNumber, 'BMLK99');
  assert.equal(result.isUncertain, false);
});

test('parseOcrProductLabel parses DD MMM YYYY and Month/Year formats', () => {
  const r1 = parseOcrProductLabel('Amul Paneer\nBEST BEFORE 25 DEC 2026', 84, []);
  assert.equal(r1.productName, 'Amul Paneer');
  assert.equal(r1.expiryDate, '2026-12-25');

  const r2 = parseOcrProductLabel('Fresh Curd\nEXP: FEB 2027', 80, []);
  assert.equal(r2.expiryDate, '2027-02-28');
  assert.equal(r2.isUncertain, true);
});

test('parseOcrProductLabel flags blurry/empty images cleanly', () => {
  const empty = parseOcrProductLabel('   ', 15, []);
  assert.equal(empty.expiryDate, null);
  assert.equal(empty.unclearImage, true);
  assert.equal(empty.isUncertain, true);
});

test('hasValidImageSignature validates JPEG and PNG bytes', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const text = Buffer.from('not-an-image');

  assert.equal(hasValidImageSignature(jpeg, 'image/jpeg'), true);
  assert.equal(hasValidImageSignature(png, 'image/png'), true);
  assert.equal(hasValidImageSignature(text, 'image/jpeg'), false);
});
