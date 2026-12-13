import { resolveStoreScope } from '../middleware/authMiddleware.js';
import { ApiError } from '../utils/validators.js';
import {
  buildFefoQueues,
  classifyBatchExpiry,
  resolveApplicableRule,
} from './expiryEngine.js';
import { listExpiryRules } from './expiryService.js';

const AI_BATCH_SELECT = `
  id,
  product_id,
  store_id,
  batch_number,
  expiry_date,
  available_quantity,
  date_received,
  status,
  product:products (
    id,
    name,
    sku,
    category,
    unit,
    unit_price
  ),
  store:stores (
    id,
    code,
    name
  )
`;

/**
 * Extracts a safe day horizon (1..90) from a natural-language question.
 */
export function extractDaysHorizon(question = '', defaultDays = 7) {
  const match = String(question).match(/\b(\d{1,2})\s*(?:day|days|d)\b/i);
  if (!match) return defaultDays;
  const parsed = Number.parseInt(match[1], 10);
  return Math.min(90, Math.max(1, parsed));
}

/**
 * Determines which validated backend tools should be invoked for a user question.
 */
export function selectToolsForQuestion(question = '') {
  const q = String(question).toLowerCase();
  const days = extractDaysHorizon(q, 7);
  const selected = new Set();

  if (/\b(already expired|expired|past expiry|spoiled)\b/.test(q)) {
    selected.add('expired_stock');
  }
  if (/\b(expir(e|ing)|within|next \d+ day|upcoming|near[- ]expiry|soon)\b/.test(q)) {
    selected.add('expiring_within_days');
  }
  if (/\b(category|categories|highest|which type)\b/.test(q)) {
    selected.add('category_risk');
  }
  if (/\b(rotate|fefo|first out|pick first|which batch|batches)\b/.test(q)) {
    selected.add('fefo_priority');
  }
  if (/\b(value|worth|cost|money|financial|rupees|inr|risk|loss|attention|immediate|critical)\b/.test(q)) {
    selected.add('store_summary');
    selected.add('expiring_within_days');
  }
  if (/\b(compare|branch|branches|store vs|between stores|across stores)\b/.test(q)) {
    selected.add('branch_comparison');
  }
  if (/\b(summary|overview|situation|status|report|how is)\b/.test(q)) {
    selected.add('store_summary');
  }

  if (selected.size === 0) {
    selected.add('store_summary');
    selected.add('expiring_within_days');
    selected.add('expired_stock');
  }

  return {
    days,
    tools: Array.from(selected),
  };
}

/**
 * Pure aggregation over evaluated FEFO & expired batches so unit tests can verify
 * exact counts, category totals, branch totals, and financial values.
 */
export function computeInventoryIntelligence(classifiedBatches = [], horizonDays = 7) {
  const { fefoQueue, expiredBatches, summary } = buildFefoQueues(classifiedBatches);

  const expiringWithinDays = fefoQueue.filter(
    (b) => b.days_remaining >= 0 && b.days_remaining <= horizonDays
  );

  const valueWithinHorizon = Number(
    expiringWithinDays.reduce((acc, b) => acc + (b.stock_value || 0), 0).toFixed(2)
  );
  const unitsWithinHorizon = expiringWithinDays.reduce(
    (acc, b) => acc + (b.available_quantity || 0),
    0
  );

  // Category aggregation for near-expiry (within horizonDays) + expired
  const categoryMap = new Map();
  for (const b of expiringWithinDays) {
    const cat = b.product?.category || 'Uncategorised';
    const entry = categoryMap.get(cat) || {
      category: cat,
      near_expiry_batches: 0,
      near_expiry_units: 0,
      near_expiry_value: 0,
    };
    entry.near_expiry_batches += 1;
    entry.near_expiry_units += b.available_quantity;
    entry.near_expiry_value = Number(
      (entry.near_expiry_value + (b.stock_value || 0)).toFixed(2)
    );
    categoryMap.set(cat, entry);
  }

  const categoryBreakdown = Array.from(categoryMap.values()).sort(
    (a, b) => b.near_expiry_units - a.near_expiry_units
  );

  // Branch aggregation
  const branchMap = new Map();
  for (const b of [...fefoQueue, ...expiredBatches]) {
    const storeId = b.store_id;
    const entry = branchMap.get(storeId) || {
      store_id: storeId,
      store_code: b.store?.code || 'N/A',
      store_name: b.store?.name || 'Store Branch',
      sellable_units: 0,
      near_expiry_units: 0,
      near_expiry_value: 0,
      expired_units: 0,
      expired_value: 0,
    };

    if (b.is_expired) {
      entry.expired_units += b.available_quantity;
      entry.expired_value = Number(
        (entry.expired_value + (b.stock_value || 0)).toFixed(2)
      );
    } else {
      entry.sellable_units += b.available_quantity;
      if (b.days_remaining <= horizonDays) {
        entry.near_expiry_units += b.available_quantity;
        entry.near_expiry_value = Number(
          (entry.near_expiry_value + (b.stock_value || 0)).toFixed(2)
        );
      }
    }
    branchMap.set(storeId, entry);
  }

  const branchComparison = Array.from(branchMap.values()).sort(
    (a, b) => b.near_expiry_value - a.near_expiry_value
  );

  return {
    horizonDays,
    summary: {
      ...summary,
      expiring_within_horizon_batches: expiringWithinDays.length,
      expiring_within_horizon_units: unitsWithinHorizon,
      expiring_within_horizon_value: valueWithinHorizon,
    },
    expiringWithinDays: expiringWithinDays.slice(0, 25),
    expiredBatches: expiredBatches.slice(0, 25),
    rotateFirstBatches: fefoQueue.filter((b) => b.is_rotate_first).slice(0, 20),
    immediateAttention: [
      ...expiredBatches.slice(0, 10),
      ...fefoQueue
        .filter((b) => b.priority === 'critical' || b.priority === 'high')
        .slice(0, 15),
    ],
    categoryBreakdown,
    branchComparison,
  };
}

/**
 * Queries real Supabase inventory records strictly within the caller's store/role scope.
 */
export async function runValidatedInventoryTools(reqDb, actor, { question, storeId }) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);
  const { days, tools } = selectToolsForQuestion(question);

  const rules = await listExpiryRules(reqDb, actor, { storeId: effectiveStoreId });

  let batchQuery = reqDb
    .from('product_batches')
    .select(AI_BATCH_SELECT)
    .neq('status', 'disposed')
    .gt('available_quantity', 0)
    .order('expiry_date', { ascending: true });

  if (effectiveStoreId) {
    batchQuery = batchQuery.eq('store_id', effectiveStoreId);
  }

  const { data: batches, error: batchErr } = await batchQuery;
  if (batchErr) {
    throw new ApiError(500, 'AI_INVENTORY_QUERY_FAILED', batchErr.message);
  }

  let alertsQuery = reqDb
    .from('expiry_alerts')
    .select('id, priority, alert_type, status')
    .in('status', ['open', 'acknowledged']);

  if (effectiveStoreId) {
    alertsQuery = alertsQuery.eq('store_id', effectiveStoreId);
  }

  const { data: activeAlerts } = await alertsQuery;

  const classified = (batches || []).map((batch) => {
    const rule = resolveApplicableRule(
      rules,
      batch.store_id,
      batch.product?.category
    );
    return classifyBatchExpiry(batch, rule);
  });

  const intelligence = computeInventoryIntelligence(classified, days);

  const permissionNote =
    tools.includes('branch_comparison') && actor.role !== 'super_admin'
      ? 'Branch comparison is restricted to your assigned store because your role does not permit viewing other store branches.'
      : null;

  return {
    toolsUsed: tools,
    horizonDays: days,
    scope: effectiveStoreId ? 'single_store' : 'all_stores',
    permissionNote,
    openAlertsCount: (activeAlerts || []).length,
    ...intelligence,
  };
}
