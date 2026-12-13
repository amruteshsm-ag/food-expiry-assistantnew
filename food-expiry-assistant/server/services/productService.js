import { supabaseAdmin } from '../config/supabase.js';
import { resolveStoreScope } from '../middleware/authMiddleware.js';
import {
  ApiError,
  assertNonEmptyString,
  isValidUuid,
  parseNonNegativeInteger,
  parseNonNegativeNumber,
  parsePagination,
  VALID_STORAGE_TYPES,
} from '../utils/validators.js';
import { logActivity } from './activityLogService.js';

const PRODUCT_SELECT = `
  id,
  store_id,
  name,
  sku,
  barcode,
  category,
  brand,
  unit,
  unit_price,
  storage_type,
  aisle_location,
  min_stock_level,
  is_active,
  created_at,
  updated_at,
  store:stores (
    id,
    code,
    name,
    city
  )
`;

function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

export async function listProducts(
  reqDb,
  actor,
  {
    storeId,
    category = '',
    storageType = '',
    search = '',
    includeInactive = false,
    page,
    limit,
  } = {}
) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);
  const pagination = parsePagination({ page, limit });

  let query = reqDb
    .from('products')
    .select(PRODUCT_SELECT, { count: 'exact' })
    .order('name', { ascending: true })
    .range(pagination.from, pagination.to);

  if (effectiveStoreId) {
    query = query.eq('store_id', effectiveStoreId);
  }
  if (!includeInactive) {
    query = query.eq('is_active', true);
  }
  if (category.trim()) {
    query = query.eq('category', category.trim());
  }
  if (storageType.trim()) {
    if (!VALID_STORAGE_TYPES.includes(storageType.trim())) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid storage_type filter.');
    }
    query = query.eq('storage_type', storageType.trim());
  }

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    query = query.or(
      `name.ilike.%${trimmedSearch}%,sku.ilike.%${trimmedSearch}%,barcode.ilike.%${trimmedSearch}%,brand.ilike.%${trimmedSearch}%`
    );
  }

  const { data: products, count, error } = await query;
  if (error) {
    throw new ApiError(500, 'PRODUCTS_FETCH_FAILED', error.message);
  }

  const productIds = (products || []).map((p) => p.id);
  const batchStatsByProduct = new Map();

  if (productIds.length > 0) {
    const { data: batches, error: batchError } = await reqDb
      .from('product_batches')
      .select('product_id, available_quantity, expiry_date, status')
      .in('product_id', productIds);

    if (batchError) {
      throw new ApiError(500, 'BATCH_SUMMARY_FAILED', batchError.message);
    }

    const today = getTodayIso();
    for (const b of batches || []) {
      const current = batchStatsByProduct.get(b.product_id) || {
        sellable_quantity: 0,
        expired_quantity: 0,
        total_quantity: 0,
        batch_count: 0,
        active_batch_count: 0,
        earliest_expiry_date: null,
      };

      current.batch_count += 1;
      const isDisposed = b.status === 'disposed';
      const isExpired = b.status === 'expired' || b.expiry_date < today;
      const isSellable =
        !isExpired &&
        !isDisposed &&
        b.status !== 'quarantined' &&
        b.status !== 'depleted';

      if (!isDisposed) {
        current.total_quantity += b.available_quantity;
      }
      if (isExpired && !isDisposed) {
        current.expired_quantity += b.available_quantity;
      }
      if (isSellable && b.available_quantity > 0) {
        current.sellable_quantity += b.available_quantity;
        current.active_batch_count += 1;
        if (
          !current.earliest_expiry_date ||
          b.expiry_date < current.earliest_expiry_date
        ) {
          current.earliest_expiry_date = b.expiry_date;
        }
      }

      batchStatsByProduct.set(b.product_id, current);
    }
  }

  const enrichedProducts = (products || []).map((product) => {
    const stats = batchStatsByProduct.get(product.id) || {
      sellable_quantity: 0,
      expired_quantity: 0,
      total_quantity: 0,
      batch_count: 0,
      active_batch_count: 0,
      earliest_expiry_date: null,
    };
    return {
      ...product,
      unit_price: Number(product.unit_price),
      ...stats,
    };
  });

  const total = count ?? enrichedProducts.length;
  return {
    products: enrichedProducts,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
    },
  };
}

export async function getProductById(reqDb, productId) {
  if (!isValidUuid(productId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid product ID format.');
  }

  const { data: product, error } = await reqDb
    .from('products')
    .select(PRODUCT_SELECT)
    .eq('id', productId)
    .maybeSingle();

  if (error) {
    throw new ApiError(500, 'PRODUCT_FETCH_FAILED', error.message);
  }
  if (!product) {
    throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found or access denied.');
  }

  const { data: batches, error: batchesError } = await reqDb
    .from('product_batches')
    .select('*')
    .eq('product_id', productId)
    .order('expiry_date', { ascending: true });

  if (batchesError) {
    throw new ApiError(500, 'PRODUCT_BATCHES_FAILED', batchesError.message);
  }

  return {
    ...product,
    unit_price: Number(product.unit_price),
    batches: batches || [],
  };
}

export async function createProduct(reqDb, actor, payload) {
  const storeId = resolveStoreScope(actor, payload.store_id);
  if (!storeId || !isValidUuid(storeId)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'A valid store_id is required when creating a product.'
    );
  }

  const name = assertNonEmptyString(payload.name, 'Product name');
  const sku = assertNonEmptyString(payload.sku, 'SKU').toUpperCase();
  const category = assertNonEmptyString(payload.category, 'Category');
  const storageType = assertNonEmptyString(payload.storage_type, 'Storage type');

  if (!VALID_STORAGE_TYPES.includes(storageType)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `storage_type must be one of: ${VALID_STORAGE_TYPES.join(', ')}.`
    );
  }

  const unitPrice = parseNonNegativeNumber(payload.unit_price, 'Unit price');
  const minStockLevel =
    payload.min_stock_level !== undefined && payload.min_stock_level !== ''
      ? parseNonNegativeInteger(payload.min_stock_level, 'Minimum stock level')
      : 0;

  const { data: storeRow, error: storeErr } = await supabaseAdmin
    .from('stores')
    .select('id, is_active')
    .eq('id', storeId)
    .maybeSingle();

  if (storeErr || !storeRow) {
    throw new ApiError(404, 'STORE_NOT_FOUND', 'Target store branch not found.');
  }
  if (!storeRow.is_active) {
    throw new ApiError(400, 'STORE_INACTIVE', 'Cannot add products to an inactive store.');
  }

  const { data: created, error } = await reqDb
    .from('products')
    .insert({
      store_id: storeId,
      name,
      sku,
      barcode: payload.barcode ? String(payload.barcode).trim() : null,
      category,
      brand: payload.brand ? String(payload.brand).trim() : '',
      unit: payload.unit ? String(payload.unit).trim() : 'pcs',
      unit_price: unitPrice,
      storage_type: storageType,
      aisle_location: payload.aisle_location ? String(payload.aisle_location).trim() : null,
      min_stock_level: minStockLevel,
      is_active: true,
      created_by: actor.id,
    })
    .select(PRODUCT_SELECT)
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new ApiError(
        409,
        'DUPLICATE_SKU',
        `SKU "${sku}" already exists in this store.`
      );
    }
    throw new ApiError(500, 'PRODUCT_CREATE_FAILED', error.message);
  }

  await logActivity({
    storeId: created.store_id,
    userId: actor.id,
    action: 'PRODUCT_CREATED',
    entityType: 'product',
    entityId: created.id,
    details: { name: created.name, sku: created.sku },
  });

  return {
    ...created,
    unit_price: Number(created.unit_price),
  };
}

export async function updateProduct(reqDb, actor, productId, payload) {
  if (!isValidUuid(productId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid product ID format.');
  }

  const { data: existing, error: fetchError } = await reqDb
    .from('products')
    .select('id, store_id')
    .eq('id', productId)
    .maybeSingle();

  if (fetchError) {
    throw new ApiError(500, 'PRODUCT_FETCH_FAILED', fetchError.message);
  }
  if (!existing) {
    throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found or access denied.');
  }

  resolveStoreScope(actor, existing.store_id);

  const updates = {};
  if (payload.name !== undefined) {
    updates.name = assertNonEmptyString(payload.name, 'Product name');
  }
  if (payload.sku !== undefined) {
    updates.sku = assertNonEmptyString(payload.sku, 'SKU').toUpperCase();
  }
  if (payload.barcode !== undefined) {
    updates.barcode = payload.barcode ? String(payload.barcode).trim() : null;
  }
  if (payload.category !== undefined) {
    updates.category = assertNonEmptyString(payload.category, 'Category');
  }
  if (payload.brand !== undefined) {
    updates.brand = payload.brand ? String(payload.brand).trim() : '';
  }
  if (payload.unit !== undefined) {
    updates.unit = assertNonEmptyString(payload.unit, 'Unit');
  }
  if (payload.unit_price !== undefined) {
    updates.unit_price = parseNonNegativeNumber(payload.unit_price, 'Unit price');
  }
  if (payload.storage_type !== undefined) {
    if (!VALID_STORAGE_TYPES.includes(payload.storage_type)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid storage_type.');
    }
    updates.storage_type = payload.storage_type;
  }
  if (payload.aisle_location !== undefined) {
    updates.aisle_location = payload.aisle_location
      ? String(payload.aisle_location).trim()
      : null;
  }
  if (payload.min_stock_level !== undefined) {
    updates.min_stock_level = parseNonNegativeInteger(
      payload.min_stock_level,
      'Minimum stock level'
    );
  }
  if (payload.is_active !== undefined) {
    updates.is_active = Boolean(payload.is_active);
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'No valid product fields provided to update.');
  }

  const { data: updated, error: updateError } = await reqDb
    .from('products')
    .update(updates)
    .eq('id', productId)
    .select(PRODUCT_SELECT)
    .single();

  if (updateError) {
    if (updateError.code === '23505') {
      throw new ApiError(409, 'DUPLICATE_SKU', 'SKU already exists in this store.');
    }
    throw new ApiError(500, 'PRODUCT_UPDATE_FAILED', updateError.message);
  }

  await logActivity({
    storeId: updated.store_id,
    userId: actor.id,
    action: 'PRODUCT_UPDATED',
    entityType: 'product',
    entityId: updated.id,
    details: { updatedFields: Object.keys(updates) },
  });

  return {
    ...updated,
    unit_price: Number(updated.unit_price),
  };
}

export async function deleteProduct(reqDb, actor, productId) {
  if (!isValidUuid(productId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid product ID format.');
  }

  const { data: existing, error: fetchError } = await reqDb
    .from('products')
    .select('id, store_id, name, sku')
    .eq('id', productId)
    .maybeSingle();

  if (fetchError) {
    throw new ApiError(500, 'PRODUCT_FETCH_FAILED', fetchError.message);
  }
  if (!existing) {
    throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found or access denied.');
  }

  resolveStoreScope(actor, existing.store_id);

  const { data: openBatches, error: batchCheckErr } = await reqDb
    .from('product_batches')
    .select('id')
    .eq('product_id', productId)
    .gt('available_quantity', 0)
    .neq('status', 'disposed')
    .limit(1);

  if (batchCheckErr) {
    throw new ApiError(500, 'BATCH_CHECK_FAILED', batchCheckErr.message);
  }

  if (openBatches && openBatches.length > 0) {
    throw new ApiError(
      409,
      'PRODUCT_HAS_STOCK',
      'Cannot delete a product that still has non-zero stock batches. Dispose or deplete batches first, or deactivate the product.'
    );
  }

  const { error: deleteErr } = await reqDb
    .from('products')
    .delete()
    .eq('id', productId);

  if (deleteErr) {
    throw new ApiError(500, 'PRODUCT_DELETE_FAILED', deleteErr.message);
  }

  await logActivity({
    storeId: existing.store_id,
    userId: actor.id,
    action: 'PRODUCT_DELETED',
    entityType: 'product',
    entityId: existing.id,
    details: { name: existing.name, sku: existing.sku },
  });

  return { deleted: true, id: productId };
}
