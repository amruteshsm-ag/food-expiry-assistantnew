import { resolveStoreScope } from '../middleware/authMiddleware.js';
import { toCsv } from '../utils/csvUtils.js';
import { ApiError } from '../utils/validators.js';
import { classifyBatchExpiry, resolveApplicableRule } from './expiryEngine.js';
import { listExpiryRules } from './expiryService.js';

export const VALID_REPORT_TYPES = [
  'near_expiry',
  'expired',
  'category',
  'store',
  'wastage',
];

/**
 * Pure analytics aggregation over products, batches, rules, and wastage records.
 */
export function computeAnalyticsSnapshot({
  productsCount = 0,
  batches = [],
  rules = [],
  wastageRecords = [],
  referenceDateStr,
}) {
  const classified = batches.map((b) => {
    const rule = resolveApplicableRule(rules, b.store_id, b.product?.category);
    return classifyBatchExpiry(b, rule, referenceDateStr);
  });

  const kpis = {
    totalProducts: productsCount,
    totalInventoryUnits: 0,
    totalActiveBatches: 0,
    expiringWithin7DaysBatches: 0,
    expiringWithin7DaysUnits: 0,
    expiredBatchesCount: 0,
    expiredUnits: 0,
    criticalBatchesCount: 0,
    criticalUnits: 0,
    nearExpiryValue: 0,
    recordedWastageUnits: 0,
    recordedWastageLoss: 0,
  };

  const categoryMap = new Map();
  const storeMap = new Map();
  const priorityMap = {
    Expired: { label: 'Expired', batches: 0, units: 0 },
    Critical: { label: 'Critical', batches: 0, units: 0 },
    High: { label: 'High', batches: 0, units: 0 },
    Medium: { label: 'Medium', batches: 0, units: 0 },
    Low: { label: 'Low', batches: 0, units: 0 },
    Normal: { label: 'Normal', batches: 0, units: 0 },
  };
  const trendBuckets = {
    Expired: { bucket: 'Expired', batches: 0, units: 0, value: 0 },
    '0-3d': { bucket: '0–3 Days', batches: 0, units: 0, value: 0 },
    '4-7d': { bucket: '4–7 Days', batches: 0, units: 0, value: 0 },
    '8-15d': { bucket: '8–15 Days', batches: 0, units: 0, value: 0 },
    '16-30d': { bucket: '16–30 Days', batches: 0, units: 0, value: 0 },
    '30d+': { bucket: '30+ Days', batches: 0, units: 0, value: 0 },
  };

  for (const b of classified) {
    if (b.status === 'disposed' || b.available_quantity <= 0) continue;

    const category = b.product?.category || 'Uncategorised';
    const catEntry = categoryMap.get(category) || {
      category,
      sellableUnits: 0,
      nearExpiryUnits: 0,
      expiredUnits: 0,
      stockValue: 0,
    };

    const storeId = b.store_id;
    const storeEntry = storeMap.get(storeId) || {
      storeId,
      storeCode: b.store?.code || 'N/A',
      storeName: b.store?.name || 'Store Branch',
      sellableUnits: 0,
      nearExpiryUnits: 0,
      expiredUnits: 0,
      atRiskValue: 0,
    };

    if (b.is_expired) {
      kpis.expiredBatchesCount += 1;
      kpis.expiredUnits += b.available_quantity;
      kpis.criticalBatchesCount += 1;
      kpis.criticalUnits += b.available_quantity;

      catEntry.expiredUnits += b.available_quantity;
      catEntry.stockValue = Number((catEntry.stockValue + b.stock_value).toFixed(2));

      storeEntry.expiredUnits += b.available_quantity;
      storeEntry.atRiskValue = Number((storeEntry.atRiskValue + b.stock_value).toFixed(2));

      priorityMap.Expired.batches += 1;
      priorityMap.Expired.units += b.available_quantity;

      trendBuckets.Expired.batches += 1;
      trendBuckets.Expired.units += b.available_quantity;
      trendBuckets.Expired.value = Number((trendBuckets.Expired.value + b.stock_value).toFixed(2));
    } else if (b.is_sellable) {
      kpis.totalActiveBatches += 1;
      kpis.totalInventoryUnits += b.available_quantity;

      catEntry.sellableUnits += b.available_quantity;
      catEntry.stockValue = Number((catEntry.stockValue + b.stock_value).toFixed(2));
      storeEntry.sellableUnits += b.available_quantity;

      if (b.days_remaining <= 7) {
        kpis.expiringWithin7DaysBatches += 1;
        kpis.expiringWithin7DaysUnits += b.available_quantity;
        kpis.nearExpiryValue = Number((kpis.nearExpiryValue + b.stock_value).toFixed(2));
        catEntry.nearExpiryUnits += b.available_quantity;
        storeEntry.nearExpiryUnits += b.available_quantity;
        storeEntry.atRiskValue = Number((storeEntry.atRiskValue + b.stock_value).toFixed(2));
      }

      if (b.priority === 'critical') {
        kpis.criticalBatchesCount += 1;
        kpis.criticalUnits += b.available_quantity;
        priorityMap.Critical.batches += 1;
        priorityMap.Critical.units += b.available_quantity;
      } else if (b.priority === 'high') {
        priorityMap.High.batches += 1;
        priorityMap.High.units += b.available_quantity;
      } else if (b.priority === 'medium') {
        priorityMap.Medium.batches += 1;
        priorityMap.Medium.units += b.available_quantity;
      } else if (b.priority === 'low') {
        priorityMap.Low.batches += 1;
        priorityMap.Low.units += b.available_quantity;
      } else {
        priorityMap.Normal.batches += 1;
        priorityMap.Normal.units += b.available_quantity;
      }

      const bucketKey =
        b.days_remaining <= 3
          ? '0-3d'
          : b.days_remaining <= 7
            ? '4-7d'
            : b.days_remaining <= 15
              ? '8-15d'
              : b.days_remaining <= 30
                ? '16-30d'
                : '30d+';
      trendBuckets[bucketKey].batches += 1;
      trendBuckets[bucketKey].units += b.available_quantity;
      trendBuckets[bucketKey].value = Number(
        (trendBuckets[bucketKey].value + b.stock_value).toFixed(2)
      );
    }

    categoryMap.set(category, catEntry);
    storeMap.set(storeId, storeEntry);
  }

  const wastageByDate = new Map();
  for (const w of wastageRecords) {
    const qty = Number(w.quantity_wasted || 0);
    const loss = Number(w.estimated_loss || 0);
    kpis.recordedWastageUnits += qty;
    kpis.recordedWastageLoss = Number((kpis.recordedWastageLoss + loss).toFixed(2));

    const dateKey = String(w.recorded_at || w.created_at || '').slice(0, 10) || 'Unknown';
    const dayEntry = wastageByDate.get(dateKey) || {
      date: dateKey,
      unitsWasted: 0,
      estimatedLoss: 0,
    };
    dayEntry.unitsWasted += qty;
    dayEntry.estimatedLoss = Number((dayEntry.estimatedLoss + loss).toFixed(2));
    wastageByDate.set(dateKey, dayEntry);
  }

  const categoryInventory = Array.from(categoryMap.values()).sort(
    (a, b) => b.sellableUnits + b.expiredUnits - (a.sellableUnits + a.expiredUnits)
  );
  const storeComparison = Array.from(storeMap.values()).sort(
    (a, b) => b.atRiskValue - a.atRiskValue
  );
  const wastageTrends = Array.from(wastageByDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  return {
    kpis,
    charts: {
      categoryInventory,
      expiryDistribution: Object.values(priorityMap),
      expiryTrends: Object.values(trendBuckets),
      storeComparison,
      wastageTrends,
    },
    classifiedBatches: classified,
  };
}

export async function getDashboardAnalytics(reqDb, actor, { storeId } = {}) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);
  const rules = await listExpiryRules(reqDb, actor, { storeId: effectiveStoreId });

  let prodCountQuery = reqDb
    .from('products')
    .select('id', { count: 'exact' })
    .eq('is_active', true)
    .limit(1);

  let batchQuery = reqDb
    .from('product_batches')
    .select(
      `
      id,
      product_id,
      store_id,
      batch_number,
      manufacturing_date,
      expiry_date,
      initial_quantity,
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
    `
    )
    .order('expiry_date', { ascending: true });

  let wastageQuery = reqDb
    .from('wastage_records')
    .select(
      `
      id,
      store_id,
      quantity_wasted,
      unit_price_snapshot,
      estimated_loss,
      reason,
      notes,
      recorded_at,
      product:products (name, sku, category, unit),
      batch:product_batches (batch_number),
      store:stores (code, name)
    `
    )
    .order('recorded_at', { ascending: false })
    .limit(500);

  if (effectiveStoreId) {
    prodCountQuery = prodCountQuery.eq('store_id', effectiveStoreId);
    batchQuery = batchQuery.eq('store_id', effectiveStoreId);
    wastageQuery = wastageQuery.eq('store_id', effectiveStoreId);
  }

  const [prodRes, batchRes, wastageRes] = await Promise.all([
    prodCountQuery,
    batchQuery,
    wastageQuery,
  ]);

  if (prodRes.error) {
    throw new ApiError(500, 'ANALYTICS_PRODUCTS_ERROR', prodRes.error.message);
  }
  if (batchRes.error) {
    throw new ApiError(500, 'ANALYTICS_BATCHES_ERROR', batchRes.error.message);
  }
  if (wastageRes.error) {
    throw new ApiError(500, 'ANALYTICS_WASTAGE_ERROR', wastageRes.error.message);
  }

  const snapshot = computeAnalyticsSnapshot({
    productsCount: prodRes.count ?? 0,
    batches: batchRes.data || [],
    rules,
    wastageRecords: wastageRes.data || [],
  });

  return {
    kpis: snapshot.kpis,
    charts: snapshot.charts,
    classifiedBatches: snapshot.classifiedBatches,
    wastageRecords: wastageRes.data || [],
  };
}

export async function generateReportData(reqDb, actor, { type, storeId }) {
  if (!VALID_REPORT_TYPES.includes(type)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `Report type must be one of: ${VALID_REPORT_TYPES.join(', ')}.`
    );
  }

  const analytics = await getDashboardAnalytics(reqDb, actor, { storeId });

  if (type === 'near_expiry') {
    const columns = [
      { key: 'store_code', label: 'Store Code' },
      { key: 'store_name', label: 'Store Name' },
      { key: 'sku', label: 'SKU' },
      { key: 'product_name', label: 'Product Name' },
      { key: 'category', label: 'Category' },
      { key: 'batch_number', label: 'Batch Number' },
      { key: 'expiry_date', label: 'Expiry Date' },
      { key: 'days_remaining', label: 'Days Remaining' },
      { key: 'priority', label: 'Priority' },
      { key: 'available_quantity', label: 'Available Qty' },
      { key: 'stock_value', label: 'Stock Value (INR)' },
    ];
    const rows = analytics.classifiedBatches
      .filter((b) => b.is_sellable && b.days_remaining <= 15)
      .map((b) => ({
        store_code: b.store?.code || '',
        store_name: b.store?.name || '',
        sku: b.product?.sku || '',
        product_name: b.product?.name || '',
        category: b.product?.category || '',
        batch_number: b.batch_number,
        expiry_date: b.expiry_date,
        days_remaining: b.days_remaining,
        priority: b.priority,
        available_quantity: b.available_quantity,
        stock_value: b.stock_value,
      }));
    return { type, columns, rows };
  }

  if (type === 'expired') {
    const columns = [
      { key: 'store_code', label: 'Store Code' },
      { key: 'sku', label: 'SKU' },
      { key: 'product_name', label: 'Product Name' },
      { key: 'category', label: 'Category' },
      { key: 'batch_number', label: 'Batch Number' },
      { key: 'expiry_date', label: 'Expired On' },
      { key: 'available_quantity', label: 'Expired Qty' },
      { key: 'stock_value', label: 'At-Risk Value (INR)' },
    ];
    const rows = analytics.classifiedBatches
      .filter((b) => b.is_expired && b.status !== 'disposed' && b.available_quantity > 0)
      .map((b) => ({
        store_code: b.store?.code || '',
        sku: b.product?.sku || '',
        product_name: b.product?.name || '',
        category: b.product?.category || '',
        batch_number: b.batch_number,
        expiry_date: b.expiry_date,
        available_quantity: b.available_quantity,
        stock_value: b.stock_value,
      }));
    return { type, columns, rows };
  }

  if (type === 'category') {
    const columns = [
      { key: 'category', label: 'Category' },
      { key: 'sellableUnits', label: 'Sellable Units' },
      { key: 'nearExpiryUnits', label: 'Near-Expiry Units (<=7d)' },
      { key: 'expiredUnits', label: 'Expired Units' },
      { key: 'stockValue', label: 'Total Stock Value (INR)' },
    ];
    return { type, columns, rows: analytics.charts.categoryInventory };
  }

  if (type === 'store') {
    const columns = [
      { key: 'storeCode', label: 'Store Code' },
      { key: 'storeName', label: 'Store Name' },
      { key: 'sellableUnits', label: 'Sellable Units' },
      { key: 'nearExpiryUnits', label: 'Near-Expiry Units (<=7d)' },
      { key: 'expiredUnits', label: 'Expired Units' },
      { key: 'atRiskValue', label: 'At-Risk Value (INR)' },
    ];
    return { type, columns, rows: analytics.charts.storeComparison };
  }

  // wastage
  const columns = [
    { key: 'recorded_at', label: 'Recorded Date' },
    { key: 'store_code', label: 'Store Code' },
    { key: 'sku', label: 'SKU' },
    { key: 'product_name', label: 'Product Name' },
    { key: 'batch_number', label: 'Batch Number' },
    { key: 'reason', label: 'Reason' },
    { key: 'quantity_wasted', label: 'Qty Wasted' },
    { key: 'unit_price_snapshot', label: 'Unit Price (INR)' },
    { key: 'estimated_loss', label: 'Estimated Loss (INR)' },
  ];
  const rows = analytics.wastageRecords.map((w) => ({
    recorded_at: String(w.recorded_at || '').slice(0, 10),
    store_code: w.store?.code || '',
    sku: w.product?.sku || '',
    product_name: w.product?.name || '',
    batch_number: w.batch?.batch_number || '',
    reason: w.reason,
    quantity_wasted: w.quantity_wasted,
    unit_price_snapshot: Number(w.unit_price_snapshot || 0).toFixed(2),
    estimated_loss: Number(w.estimated_loss || 0).toFixed(2),
  }));
  return { type, columns, rows };
}

export async function generateReportCsv(reqDb, actor, { type, storeId }) {
  const { columns, rows } = await generateReportData(reqDb, actor, { type, storeId });
  return {
    filename: `food-expiry-${type}-report-${new Date().toISOString().slice(0, 10)}.csv`,
    csv: toCsv(columns, rows),
  };
}
