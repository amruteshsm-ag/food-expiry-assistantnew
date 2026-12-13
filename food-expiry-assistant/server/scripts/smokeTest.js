import assert from 'node:assert/strict';

const BASE_URL = process.env.SMOKE_BASE_URL || 'http://localhost:5000';

async function expectStatus(path, { method = 'GET', expectedStatus }) {
  const response = await fetch(`${BASE_URL}${path}`, { method });
  assert.equal(
    response.status,
    expectedStatus,
    `Expected ${method} ${path} to return ${expectedStatus}, got ${response.status}`
  );
  return response;
}

async function run() {
  console.log(`Running smoke checks against ${BASE_URL}...`);

  const healthRes = await expectStatus('/api/health', { expectedStatus: 200 });
  const healthJson = await healthRes.json();
  assert.equal(healthJson.success, true);
  assert.equal(healthJson.data.status, 'healthy');
  assert.equal(
    healthRes.headers.get('x-content-type-options'),
    'nosniff',
    'Expected X-Content-Type-Options security header'
  );
  assert.equal(
    healthRes.headers.get('x-frame-options'),
    'DENY',
    'Expected X-Frame-Options security header'
  );

  const dbRes = await expectStatus('/api/health/db', { expectedStatus: 200 });
  const dbJson = await dbRes.json();
  assert.equal(dbJson.data.configured, true);

  await expectStatus('/api/auth/setup-status', { expectedStatus: 200 });

  // Verify every protected route rejects unauthenticated access with 401
  const protectedGets = [
    '/api/auth/me',
    '/api/stores',
    '/api/users',
    '/api/products',
    '/api/batches',
    '/api/expiry/fefo',
    '/api/expiry/rules',
    '/api/alerts',
    '/api/ai/status',
    '/api/analytics/dashboard',
    '/api/analytics/reports',
    '/api/analytics/reports/export',
  ];

  for (const endpoint of protectedGets) {
    await expectStatus(endpoint, { expectedStatus: 401 });
  }

  await expectStatus('/api/ocr/scan', { method: 'POST', expectedStatus: 401 });
  await expectStatus('/api/ai/chat', { method: 'POST', expectedStatus: 401 });
  await expectStatus('/api/nonexistent-route', { expectedStatus: 404 });

  console.log('All smoke checks passed successfully.');
}

run().catch((err) => {
  console.error('Smoke test failed:', err.message);
  process.exit(1);
});
