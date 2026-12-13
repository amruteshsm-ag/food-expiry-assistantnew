import assert from 'node:assert/strict';
import test from 'node:test';
import { requireRole, resolveStoreScope } from '../middleware/authMiddleware.js';
import { createRateLimiter } from '../middleware/securityMiddleware.js';
import { hasValidImageSignature } from '../middleware/uploadMiddleware.js';
import {
  isValidIsoDate,
  parseNonNegativeNumber,
  parsePositiveInteger,
} from '../utils/validators.js';

test('resolveStoreScope enforces strict branch isolation for non-super-admins', () => {
  const superAdmin = { id: 'u1', role: 'super_admin', store_id: null };
  assert.equal(resolveStoreScope(superAdmin, 'store-2'), 'store-2');
  assert.equal(resolveStoreScope(superAdmin, null), null);

  const manager = { id: 'u2', role: 'store_manager', store_id: 'store-1' };
  assert.equal(resolveStoreScope(manager, null), 'store-1');
  assert.equal(resolveStoreScope(manager, 'store-1'), 'store-1');

  assert.throws(() => resolveStoreScope(manager, 'store-2'), {
    code: 'STORE_ACCESS_DENIED',
    statusCode: 403,
  });
});

test('requireRole permits allowed roles and blocks unauthorized roles with 403', () => {
  const middleware = requireRole('super_admin', 'store_manager');

  let allowedErr = 'unset';
  middleware({ user: { role: 'store_manager' } }, {}, (err) => {
    allowedErr = err;
  });
  assert.equal(allowedErr, undefined);

  let deniedErr = null;
  middleware({ user: { role: 'inventory_staff' } }, {}, (err) => {
    deniedErr = err;
  });
  assert.equal(deniedErr?.statusCode, 403);
  assert.equal(deniedErr?.code, 'FORBIDDEN');
});

test('hasValidImageSignature accepts JPEG/PNG magic bytes and rejects spoofed files', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const fake = Buffer.from('MZfake-executable-payload');

  assert.equal(hasValidImageSignature(jpeg, 'image/jpeg'), true);
  assert.equal(hasValidImageSignature(png, 'image/png'), true);
  assert.equal(hasValidImageSignature(fake, 'image/jpeg'), false);
  assert.equal(hasValidImageSignature(fake, 'image/png'), false);
});

test('validators check ISO dates and numeric bounds', () => {
  assert.equal(isValidIsoDate('2026-12-31'), true);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidIsoDate('31-12-2026'), false);

  assert.equal(parseNonNegativeNumber('0', 'Price'), 0);
  assert.throws(() => parseNonNegativeNumber('-5', 'Price'));

  assert.equal(parsePositiveInteger(5, 'Qty'), 5);
  assert.throws(() => parsePositiveInteger(0, 'Qty'));
});

test('createRateLimiter blocks requests exceeding maxRequests inside window', () => {
  const limiter = createRateLimiter({ windowMs: 60000, maxRequests: 2 });
  const req = { ip: '127.0.0.1' };
  const makeRes = () => {
    const out = { statusCode: 200, body: null };
    return {
      status(code) {
        out.statusCode = code;
        return this;
      },
      json(payload) {
        out.body = payload;
        return out;
      },
      out,
    };
  };

  let nextCalls = 0;
  limiter(req, makeRes(), () => {
    nextCalls += 1;
  });
  limiter(req, makeRes(), () => {
    nextCalls += 1;
  });

  const thirdRes = makeRes();
  limiter(req, thirdRes, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 2);
  assert.equal(thirdRes.out.statusCode, 429);
  assert.equal(thirdRes.out.body?.error?.code, 'RATE_LIMIT_EXCEEDED');
});
