import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOcrLabelText } from '../services/ocrDateParser.js';

test('extracts MFG and EXP dates with DD/MM/YYYY format', () => {
  const sample = `
    NANDINI GOODLIFE MILK
    B.NO: BMLK2409
    MFG: 10/11/2026
    EXP: 10/02/2027
  `;
  const result = parseOcrLabelText(sample, 88);
  assert.equal(result.manufacturingDate, '2026-11-10');
  assert.equal(result.expiryDate, '2027-02-10');
  assert.equal(result.batchNumber, 'BMLK2409');
  assert.equal(result.isUncertain, false);
});

test('extracts DD MMM YYYY and ISO dates with BEST BEFORE / PKD keywords', () => {
  const sample = `
    PKD 05 DEC 2026
    BEST BEFORE 2027-03-15
  `;
  const result = parseOcrLabelText(sample, 92);
  assert.equal(result.manufacturingDate, '2026-12-05');
  assert.equal(result.expiryDate, '2027-03-15');
});

test('resolves Month/Year expiry format to end of month with warning', () => {
  const sample = 'EXP: FEB 2027';
  const result = parseOcrLabelText(sample, 84);
  assert.equal(result.expiryDate, '2027-02-28');
  assert.equal(result.isUncertain, true);
  assert.ok(result.warnings.length > 0);
});

test('infers unlabeled chronological dates and flags uncertainty', () => {
  const sample = '12.10.2026  25.12.2026';
  const result = parseOcrLabelText(sample, 80);
  assert.equal(result.manufacturingDate, '2026-10-12');
  assert.equal(result.expiryDate, '2026-12-25');
  assert.equal(result.isUncertain, true);
});

test('handles empty or blurry unreadable OCR text gracefully', () => {
  const result = parseOcrLabelText('   ', 18);
  assert.equal(result.expiryDate, null);
  assert.equal(result.isUncertain, true);
  assert.equal(result.needsConfirmation, true);
  assert.ok(result.warnings.length > 0);
});
