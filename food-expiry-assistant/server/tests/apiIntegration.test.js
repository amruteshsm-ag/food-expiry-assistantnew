import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../app.js';
import { buildStoreSnapshot, formatGroundedAnswer } from '../services/aiAssistantService.js';
import { evaluateAlertItems } from '../services/alertService.js';
import { buildDashboardSummary } from '../services/dashboardService.js';
import { formatQuantityWithUnit, generateBatchNumber } from '../services/inventoryService.js';
import { parseOcrProductLabel } from '../services/ocrParser.js';
import { assertValidQuantityUnit, parsePositiveNumber } from '../utils/validators.js';

function startTestServer() {
  const app = createApp({ enableRequestLogging: false });
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${address.port}`,
      });
    });
  });
}

test('API integration: health, security headers, 404 envelope, and auth guards', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const rootRes = await fetch(`${baseUrl}/`);
  assert.equal(rootRes.status, 200);
  const rootBody = await rootRes.json();
  assert.equal(rootBody.success, true);

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(healthRes.headers.get('x-powered-by'), null);
  const healthBody = await healthRes.json();
  assert.equal(healthBody.success, true);
  assert.equal(healthBody.data.phase, 8);
  assert.equal(healthBody.data.status, 'healthy');

  const notFoundRes = await fetch(`${baseUrl}/api/non-existent-route`);
  assert.equal(notFoundRes.status, 404);
  const notFoundBody = await notFoundRes.json();
  assert.equal(notFoundBody.success, false);

  const protectedEndpoints = [
    { method: 'GET', path: '/api/auth/me' },
    { method: 'GET', path: '/api/dashboard' },
    { method: 'GET', path: '/api/inventory' },
    { method: 'GET', path: '/api/batches' },
    { method: 'POST', path: '/api/ocr/scan' },
    { method: 'POST', path: '/api/ocr/save' },
    { method: 'GET', path: '/api/alerts' },
    { method: 'GET', path: '/api/ai/status' },
    { method: 'POST', path: '/api/ai/chat' },
  ];

  for (const endpoint of protectedEndpoints) {
    const res = await fetch(`${baseUrl}${endpoint.path}`, {
      method: endpoint.method,
      headers: { 'Content-Type': 'application/json' },
      body: endpoint.method === 'POST' ? JSON.stringify({}) : undefined,
    });
    assert.ok(
      [401, 503].includes(res.status),
      `Expected ${endpoint.method} ${endpoint.path} to reject with 401 or 503, got ${res.status}`
    );
    const body = await res.json();
    assert.equal(body.success, false);
  }
});

test('End-to-end retail workflow: OCR -> quantity/unit validation -> FEFO alerts -> AI summary', () => {
  const ref = '2026-12-16';
  const scanned = parseOcrProductLabel('Amul Paneer\nEXP: 17/12/2026\nB.NO: PAN-01', 91, [
    { id: 'prod-paneer', product_name: 'Amul Paneer', category: 'Dairy' },
  ]);

  assert.equal(scanned.productName, 'Amul Paneer');
  assert.equal(scanned.expiryDate, '2026-12-17');
  assert.equal(scanned.isUncertain, false);

  const qty = parsePositiveNumber('2.5', 'Quantity');
  const unit = assertValidQuantityUnit('kg');
  const batchNumber = scanned.batchNumber || generateBatchNumber(scanned.expiryDate);

  const batches = [
    {
      id: 'b-paneer-1',
      product_id: 'prod-paneer',
      batch_number: batchNumber,
      quantity: qty,
      quantity_unit: unit,
      expiry_date: scanned.expiryDate,
      received_date: ref,
      created_at: `${ref}T09:00:00Z`,
      status: 'active',
      product: { id: 'prod-paneer', product_name: scanned.productName, category: 'Dairy' },
    },
    {
      id: 'b-milk-exp',
      product_id: 'prod-milk',
      batch_number: 'B-261215-001',
      quantity: 1.5,
      quantity_unit: assertValidQuantityUnit('L'),
      expiry_date: '2026-12-15',
      received_date: '2026-12-10',
      created_at: '2026-12-10T09:00:00Z',
      status: 'active',
      product: { id: 'prod-milk', product_name: 'Toned Milk', category: 'Dairy' },
    },
  ];

  assert.equal(formatQuantityWithUnit(batches[0].quantity, batches[0].quantity_unit), '2.5 kg');

  const alerts = evaluateAlertItems(batches, { referenceDateStr: ref });
  assert.equal(alerts.summary.expired, 1);
  assert.equal(alerts.summary.urgent, 1);
  const urgentAlert = alerts.items.find((item) => item.id === 'b-paneer-1');
  assert.equal(urgentAlert.is_rotate_first, true);
  assert.match(urgentAlert.recommended_action, /FEFO #1/);

  const dashboard = buildDashboardSummary(2, batches, ref);
  assert.equal(dashboard.counts.totalProducts, 2);
  assert.equal(dashboard.counts.expired, 1);
  assert.equal(dashboard.counts.expiringSoon, 1);
  assert.equal(dashboard.counts.immediateAttention, 2);

  const snapshot = buildStoreSnapshot(batches, ref);
  const answer = formatGroundedAnswer('Which products expire tomorrow?', snapshot);
  assert.match(answer, /Amul Paneer/);
  assert.match(answer, /2\.5 kg/);
});
