import { ApiError } from '../utils/validators.js';
import { classifyBatchExpiry } from './expiryClassifier.js';

export function buildDashboardSummary(productsCount = 0, batches = [], referenceDateStr) {
  const activeBatches = batches
    .map((b) => ({
      ...b,
      quantity: Number(b.quantity || 0),
      quantity_unit: b.quantity_unit || 'pcs',
    }))
    .filter((b) => b.status !== 'removed' && b.status !== 'wasted' && b.quantity > 0);

  const classified = activeBatches.map((b) =>
    classifyBatchExpiry(b, undefined, referenceDateStr)
  );

  const expiredItems = classified.filter((b) => b.priority === 'Expired');
  const urgentItems = classified.filter((b) => b.priority === 'Urgent');
  const warningItems = classified.filter((b) => b.priority === 'Warning');
  const safeItems = classified.filter((b) => b.priority === 'Safe');

  // Immediate attention = Expired + Urgent (0-3 days), ordered earliest expiry first (FEFO)
  const immediateAttention = [...expiredItems, ...urgentItems]
    .sort((a, b) => a.expiry_date.localeCompare(b.expiry_date))
    .slice(0, 8);

  // Recent inventory entries (latest created_at)
  const recentEntries = [...classified]
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .slice(0, 6);

  return {
    counts: {
      totalProducts: productsCount,
      expiringSoon: urgentItems.length + warningItems.length,
      expired: expiredItems.length,
      immediateAttention: expiredItems.length + urgentItems.length,
    },
    chartData: [
      { category: 'Expired', batches: expiredItems.length },
      { category: 'Urgent (1–3d)', batches: urgentItems.length },
      { category: 'Warning (4–7d)', batches: warningItems.length },
      { category: 'Safe (>7d)', batches: safeItems.length },
    ],
    immediateAttention,
    recentEntries,
  };
}

export async function getSimpleDashboard(reqDb, user) {
  const [prodRes, batchRes] = await Promise.all([
    reqDb
      .from('products')
      .select('id', { count: 'exact' })
      .eq('store_id', user.store_id)
      .limit(1),
    reqDb
      .from('product_batches')
      .select(
        `
        id,
        product_id,
        batch_number,
        quantity,
        quantity_unit,
        expiry_date,
        received_date,
        status,
        created_at,
        product:products (
          id,
          product_name,
          category,
          brand
        )
      `
      )
      .eq('store_id', user.store_id)
      .order('expiry_date', { ascending: true }),
  ]);

  if (prodRes.error) {
    throw new ApiError(500, 'DASHBOARD_PRODUCTS_ERROR', prodRes.error.message);
  }
  if (batchRes.error) {
    throw new ApiError(500, 'DASHBOARD_BATCHES_ERROR', batchRes.error.message);
  }

  return buildDashboardSummary(prodRes.count ?? 0, batchRes.data || []);
}
