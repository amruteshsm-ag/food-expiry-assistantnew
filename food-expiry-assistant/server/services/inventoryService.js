import {
  ApiError,
  assertNonEmptyString,
  assertValidQuantityUnit,
  isValidIsoDate,
  isValidUuid,
  parsePositiveNumber,
} from '../utils/validators.js';
import { classifyBatchExpiry, getTodayIsoDate } from './expiryClassifier.js';

export function formatQuantityWithUnit(quantity, unit = 'pcs') {
  const num = Number(quantity || 0);
  const formatted = Number.isInteger(num) ? String(num) : String(Number(num.toFixed(2)));
  return `${formatted} ${unit || 'pcs'}`;
}

export function summarizeUnitTotals(batches = []) {
  const totalsByUnit = new Map();
  for (const b of batches) {
    const unit = b.quantity_unit || 'pcs';
    const next = (totalsByUnit.get(unit) || 0) + Number(b.quantity || 0);
    totalsByUnit.set(unit, Math.round(next * 100) / 100);
  }
  if (totalsByUnit.size === 0) return '0';
  return Array.from(totalsByUnit.entries())
    .map(([unit, qty]) => formatQuantityWithUnit(qty, unit))
    .join(' + ');
}

/**
 * Generates a short readable SKU when the employee does not supply one.
 */
export function generateSku(productName = '', category = '') {
  const catCode =
    String(category || 'GEN')
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || 'GEN';
  const nameCode =
    String(productName || 'ITEM')
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 4)
      .toUpperCase() || 'ITEM';
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${catCode}-${nameCode}-${suffix}`;
}

/**
 * Generates a unique readable batch number from expiry date and random suffix.
 */
export function generateBatchNumber(expiryDateStr = getTodayIsoDate()) {
  const compactDate = String(expiryDateStr).replace(/-/g, '').slice(2); // YYMMDD
  const suffix = Math.floor(100 + Math.random() * 900);
  return `B-${compactDate}-${suffix}`;
}

export async function listInventory(reqDb, user, { search = '', category = '' } = {}) {
  let prodQuery = reqDb
    .from('products')
    .select('id, store_id, product_name, category, barcode, brand, sku, created_at')
    .eq('store_id', user.store_id)
    .order('product_name', { ascending: true });

  if (category.trim()) {
    prodQuery = prodQuery.eq('category', category.trim());
  }

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    prodQuery = prodQuery.or(
      `product_name.ilike.%${trimmedSearch}%,barcode.ilike.%${trimmedSearch}%,brand.ilike.%${trimmedSearch}%`
    );
  }

  const { data: products, error: prodErr } = await prodQuery;
  if (prodErr) {
    throw new ApiError(500, 'INVENTORY_FETCH_FAILED', prodErr.message);
  }

  const productIds = (products || []).map((p) => p.id);
  const batchesByProduct = new Map();

  if (productIds.length > 0) {
    const { data: batches, error: batchErr } = await reqDb
      .from('product_batches')
      .select('id, product_id, batch_number, quantity, quantity_unit, expiry_date, received_date, status, created_at')
      .eq('store_id', user.store_id)
      .in('product_id', productIds)
      .order('expiry_date', { ascending: true });

    if (batchErr) {
      if (batchErr.message?.includes('quantity_unit')) {
        throw new ApiError(
          503,
          'SCHEMA_UPDATE_REQUIRED',
          'Database column quantity_unit is missing. Run supabase/004_add_quantity_unit.sql in Supabase SQL Editor.'
        );
      }
      throw new ApiError(500, 'BATCHES_FETCH_FAILED', batchErr.message);
    }

    for (const batch of batches || []) {
      const normalized = {
        ...batch,
        quantity: Number(batch.quantity),
        quantity_unit: batch.quantity_unit || 'pcs',
      };
      const classified = classifyBatchExpiry(normalized);
      const list = batchesByProduct.get(batch.product_id) || [];
      list.push(classified);
      batchesByProduct.set(batch.product_id, list);
    }
  }

  return (products || []).map((product) => {
    const allBatches = batchesByProduct.get(product.id) || [];
    const activeBatches = allBatches.filter(
      (b) => b.status !== 'removed' && b.status !== 'wasted' && b.quantity > 0
    );

    const sellableBatches = [];
    const expiredBatches = [];
    let sellableQuantity = 0;
    let expiredQuantity = 0;

    for (const b of activeBatches) {
      if (b.is_expired) {
        expiredBatches.push(b);
        expiredQuantity = Math.round((expiredQuantity + b.quantity) * 100) / 100;
      } else {
        sellableBatches.push(b);
        sellableQuantity = Math.round((sellableQuantity + b.quantity) * 100) / 100;
      }
    }

    const earliestSellable = sellableBatches[0] || null;
    const earliestAny = activeBatches[0] || null;
    const defaultUnit =
      earliestAny?.quantity_unit || allBatches[0]?.quantity_unit || 'pcs';

    return {
      ...product,
      sellable_quantity: sellableQuantity,
      expired_quantity: expiredQuantity,
      sellable_display: summarizeUnitTotals(sellableBatches),
      expired_display: expiredBatches.length > 0 ? summarizeUnitTotals(expiredBatches) : '0',
      default_unit: defaultUnit,
      batch_count: activeBatches.length,
      earliest_expiry: earliestSellable?.expiry_date || earliestAny?.expiry_date || null,
      priority: earliestAny?.priority || 'Safe',
      batches: activeBatches,
    };
  });
}

async function insertBatchRow(
  reqDb,
  { product, storeId, expiryDate, quantity, quantityUnit, batchNumber, ocrRawText }
) {
  const cleanBatchNo = batchNumber?.trim()
    ? batchNumber.trim().toUpperCase()
    : generateBatchNumber(expiryDate);

  const { data, error } = await reqDb
    .from('product_batches')
    .insert({
      product_id: product.id,
      store_id: storeId,
      batch_number: cleanBatchNo,
      quantity,
      quantity_unit: quantityUnit,
      expiry_date: expiryDate,
      received_date: getTodayIsoDate(),
      status: 'active',
      ...(ocrRawText ? { ocr_raw_text: ocrRawText } : {}),
    })
    .select('*')
    .single();

  if (error) {
    if (error.message?.includes('quantity_unit')) {
      throw new ApiError(
        503,
        'SCHEMA_UPDATE_REQUIRED',
        'Database column quantity_unit is missing. Run supabase/004_add_quantity_unit.sql in Supabase SQL Editor.'
      );
    }
    if (error.code === '23505') {
      throw new ApiError(
        409,
        'DUPLICATE_BATCH',
        `Batch "${cleanBatchNo}" already exists for ${product.product_name}.`
      );
    }
    throw new ApiError(500, 'BATCH_CREATE_FAILED', error.message);
  }

  return classifyBatchExpiry({
    ...data,
    quantity: Number(data.quantity),
    quantity_unit: data.quantity_unit || quantityUnit,
  });
}

/**
 * Quick entry: creates a new product (or reuses an existing matching product
 * in the same store) and adds a new batch with decimal quantity + unit.
 */
export async function quickAddEntry(reqDb, user, payload) {
  const expiryDate = assertNonEmptyString(payload.expiry_date, 'Expiry date');
  if (!isValidIsoDate(expiryDate)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Expiry date must be YYYY-MM-DD.');
  }

  const quantity = parsePositiveNumber(payload.quantity, 'Quantity');
  const quantityUnit = assertValidQuantityUnit(payload.quantity_unit);
  const barcode = payload.barcode ? String(payload.barcode).trim() : null;
  const brand = payload.brand ? String(payload.brand).trim() : '';

  let product = null;
  let createdNewProduct = false;

  if (payload.product_id) {
    if (!isValidUuid(payload.product_id)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid product ID.');
    }
    const { data, error } = await reqDb
      .from('products')
      .select('id, store_id, product_name, category, barcode, brand, sku')
      .eq('id', payload.product_id)
      .eq('store_id', user.store_id)
      .maybeSingle();

    if (error) throw new ApiError(500, 'PRODUCT_LOOKUP_FAILED', error.message);
    if (!data) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');
    product = data;
  } else {
    const productName = assertNonEmptyString(payload.product_name, 'Product name');
    const category = assertNonEmptyString(payload.category, 'Category');

    // Reuse existing product if matching by barcode or exact name (case-insensitive)
    if (barcode) {
      const { data: byBarcode } = await reqDb
        .from('products')
        .select('id, store_id, product_name, category, barcode, brand, sku')
        .eq('store_id', user.store_id)
        .eq('barcode', barcode)
        .limit(1)
        .maybeSingle();
      if (byBarcode) product = byBarcode;
    }

    if (!product) {
      const { data: byName } = await reqDb
        .from('products')
        .select('id, store_id, product_name, category, barcode, brand, sku')
        .eq('store_id', user.store_id)
        .ilike('product_name', productName)
        .limit(1)
        .maybeSingle();
      if (byName) product = byName;
    }

    if (!product) {
      const { data: inserted, error: prodErr } = await reqDb
        .from('products')
        .insert({
          store_id: user.store_id,
          product_name: productName,
          category,
          barcode,
          brand,
          sku: generateSku(productName, category),
        })
        .select('id, store_id, product_name, category, barcode, brand, sku')
        .single();

      if (prodErr) {
        throw new ApiError(500, 'PRODUCT_CREATE_FAILED', prodErr.message);
      }
      product = inserted;
      createdNewProduct = true;
    }
  }

  const batch = await insertBatchRow(reqDb, {
    product,
    storeId: user.store_id,
    expiryDate,
    quantity,
    quantityUnit,
    batchNumber: payload.batch_number,
    ocrRawText: payload.ocr_raw_text,
  });

  return {
    product,
    batch,
    createdNewProduct,
  };
}

export async function addBatchToProduct(reqDb, user, productId, payload) {
  return quickAddEntry(reqDb, user, {
    ...payload,
    product_id: productId,
  });
}

export async function updateProduct(reqDb, user, productId, payload) {
  if (!isValidUuid(productId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid product ID.');
  }

  const updates = {};
  if (payload.product_name !== undefined) {
    updates.product_name = assertNonEmptyString(payload.product_name, 'Product name');
  }
  if (payload.category !== undefined) {
    updates.category = assertNonEmptyString(payload.category, 'Category');
  }
  if (payload.barcode !== undefined) {
    updates.barcode = payload.barcode ? String(payload.barcode).trim() : null;
  }
  if (payload.brand !== undefined) {
    updates.brand = payload.brand ? String(payload.brand).trim() : '';
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'No valid fields provided to update.');
  }

  const { data, error } = await reqDb
    .from('products')
    .update(updates)
    .eq('id', productId)
    .eq('store_id', user.store_id)
    .select('id, store_id, product_name, category, barcode, brand, sku, created_at')
    .maybeSingle();

  if (error) throw new ApiError(500, 'PRODUCT_UPDATE_FAILED', error.message);
  if (!data) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');

  return data;
}

export async function deleteProduct(reqDb, user, productId) {
  if (!isValidUuid(productId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid product ID.');
  }

  const { data, error } = await reqDb
    .from('products')
    .delete()
    .eq('id', productId)
    .eq('store_id', user.store_id)
    .select('id')
    .maybeSingle();

  if (error) throw new ApiError(500, 'PRODUCT_DELETE_FAILED', error.message);
  if (!data) throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found.');

  return { deleted: true, id: productId };
}
