import { resolveStoreScope } from '../middleware/authMiddleware.js';
import {
  ApiError,
  assertNonEmptyString,
  isValidIsoDate,
  isValidUuid,
  parseNonNegativeInteger,
  parsePagination,
  parsePositiveInteger,
  VALID_BATCH_STATUSES,
  VALID_MOVEMENT_TYPES,
  VALID_WASTAGE_REASONS,
} from '../utils/validators.js';
import { logActivity } from './activityLogService.js';
import { triggerBatchAlertsOnChange } from './alertService.js';

const BATCH_SELECT = `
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
  label_image_path,
  ocr_confidence,
  is_date_verified,
  verified_at,
  created_at,
  updated_at,
  product:products (
    id,
    name,
    sku,
    barcode,
    category,
    brand,
    unit,
    unit_price,
    storage_type
  ),
  store:stores (
    id,
    code,
    name
  )
`;

function computeDaysRemaining(expiryDateStr) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMs = new Date(`${todayStr}T00:00:00Z`).getTime();
  const expMs = new Date(`${expiryDateStr}T00:00:00Z`).getTime();
  return Math.round((expMs - todayMs) / (1000 * 60 * 60 * 24));
}

function deriveInitialBatchStatus(expiryDateStr, availableQty) {
  if (availableQty === 0) return 'depleted';
  const days = computeDaysRemaining(expiryDateStr);
  if (days < 0) return 'expired';
  if (days <= 3) return 'critical';
  if (days <= 7) return 'near_expiry';
  return 'active';
}

export async function listBatches(
  reqDb,
  actor,
  { storeId, productId, status = '', search = '', page, limit } = {}
) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);
  const pagination = parsePagination({ page, limit });

  let query = reqDb
    .from('product_batches')
    .select(BATCH_SELECT, { count: 'exact' })
    .order('expiry_date', { ascending: true })
    .order('created_at', { ascending: true })
    .range(pagination.from, pagination.to);

  if (effectiveStoreId) {
    query = query.eq('store_id', effectiveStoreId);
  }
  if (productId) {
    if (!isValidUuid(productId)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid productId filter.');
    }
    query = query.eq('product_id', productId);
  }
  if (status.trim()) {
    if (!VALID_BATCH_STATUSES.includes(status.trim())) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid batch status filter.');
    }
    query = query.eq('status', status.trim());
  }

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    query = query.ilike('batch_number', `%${trimmedSearch}%`);
  }

  const { data: batches, count, error } = await query;
  if (error) {
    throw new ApiError(500, 'BATCHES_FETCH_FAILED', error.message);
  }

  const enriched = (batches || []).map((b) => ({
    ...b,
    days_remaining: computeDaysRemaining(b.expiry_date),
    product: b.product
      ? { ...b.product, unit_price: Number(b.product.unit_price) }
      : null,
  }));

  const total = count ?? enriched.length;
  return {
    batches: enriched,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
    },
  };
}

export async function createBatch(reqDb, actor, payload) {
  const productId = assertNonEmptyString(payload.product_id, 'Product ID');
  if (!isValidUuid(productId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid product_id format.');
  }

  const { data: product, error: prodError } = await reqDb
    .from('products')
    .select('id, store_id, name, sku, is_active')
    .eq('id', productId)
    .maybeSingle();

  if (prodError) {
    throw new ApiError(500, 'PRODUCT_LOOKUP_FAILED', prodError.message);
  }
  if (!product) {
    throw new ApiError(404, 'PRODUCT_NOT_FOUND', 'Product not found or access denied.');
  }

  resolveStoreScope(actor, product.store_id);

  const batchNumber = assertNonEmptyString(payload.batch_number, 'Batch number').toUpperCase();
  const expiryDate = assertNonEmptyString(payload.expiry_date, 'Expiry date');
  if (!isValidIsoDate(expiryDate)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'expiry_date must be a valid YYYY-MM-DD date.');
  }

  let manufacturingDate = null;
  if (payload.manufacturing_date) {
    if (!isValidIsoDate(payload.manufacturing_date)) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'manufacturing_date must be a valid YYYY-MM-DD date.'
      );
    }
    manufacturingDate = payload.manufacturing_date.trim();
    if (expiryDate < manufacturingDate) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'Expiry date cannot be earlier than manufacturing date.'
      );
    }
  }

  const dateReceived = payload.date_received
    ? payload.date_received.trim()
    : new Date().toISOString().slice(0, 10);
  if (!isValidIsoDate(dateReceived)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'date_received must be a valid YYYY-MM-DD date.');
  }

  const initialQty = parseNonNegativeInteger(payload.initial_quantity, 'Initial quantity');
  const availableQty =
    payload.available_quantity !== undefined && payload.available_quantity !== ''
      ? parseNonNegativeInteger(payload.available_quantity, 'Available quantity')
      : initialQty;

  const status = deriveInitialBatchStatus(expiryDate, availableQty);

  const { data: created, error: insertError } = await reqDb
    .from('product_batches')
    .insert({
      product_id: product.id,
      store_id: product.store_id,
      batch_number: batchNumber,
      manufacturing_date: manufacturingDate,
      expiry_date: expiryDate,
      initial_quantity: initialQty,
      available_quantity: availableQty,
      date_received: dateReceived,
      status,
      label_image_path: payload.label_image_path || null,
      ocr_raw_text: payload.ocr_raw_text || null,
      ocr_confidence:
        payload.ocr_confidence !== undefined && payload.ocr_confidence !== null
          ? Number(payload.ocr_confidence)
          : null,
      is_date_verified: payload.is_date_verified !== undefined ? Boolean(payload.is_date_verified) : true,
      verified_by: actor.id,
      verified_at: new Date().toISOString(),
      created_by: actor.id,
    })
    .select(BATCH_SELECT)
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      throw new ApiError(
        409,
        'DUPLICATE_BATCH',
        `Batch "${batchNumber}" already exists for ${product.name}.`
      );
    }
    throw new ApiError(500, 'BATCH_CREATE_FAILED', insertError.message);
  }

  if (availableQty > 0) {
    await reqDb.from('stock_movements').insert({
      store_id: product.store_id,
      product_id: product.id,
      batch_id: created.id,
      movement_type: 'received',
      quantity_change: availableQty,
      previous_quantity: 0,
      new_quantity: availableQty,
      reason: 'Initial batch stock received',
      performed_by: actor.id,
    });
  }

  await logActivity({
    storeId: product.store_id,
    userId: actor.id,
    action: 'BATCH_CREATED',
    entityType: 'product_batch',
    entityId: created.id,
    details: {
      product_id: product.id,
      batch_number: batchNumber,
      expiry_date: expiryDate,
      quantity: availableQty,
    },
  });

  await triggerBatchAlertsOnChange(reqDb, actor, created.id);

  return {
    ...created,
    days_remaining: computeDaysRemaining(created.expiry_date),
  };
}

export async function updateBatch(reqDb, actor, batchId, payload) {
  if (!isValidUuid(batchId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid batch ID format.');
  }

  const { data: existing, error: fetchError } = await reqDb
    .from('product_batches')
    .select('*')
    .eq('id', batchId)
    .maybeSingle();

  if (fetchError) {
    throw new ApiError(500, 'BATCH_LOOKUP_FAILED', fetchError.message);
  }
  if (!existing) {
    throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found or access denied.');
  }

  resolveStoreScope(actor, existing.store_id);

  const updates = {};
  if (payload.batch_number !== undefined) {
    updates.batch_number = assertNonEmptyString(payload.batch_number, 'Batch number').toUpperCase();
  }
  if (payload.manufacturing_date !== undefined) {
    if (payload.manufacturing_date && !isValidIsoDate(payload.manufacturing_date)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid manufacturing_date.');
    }
    updates.manufacturing_date = payload.manufacturing_date || null;
  }
  if (payload.expiry_date !== undefined) {
    if (!isValidIsoDate(payload.expiry_date)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid expiry_date.');
    }
    updates.expiry_date = payload.expiry_date;
  }
  if (payload.date_received !== undefined) {
    if (!isValidIsoDate(payload.date_received)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid date_received.');
    }
    updates.date_received = payload.date_received;
  }
  if (payload.status !== undefined) {
    if (!VALID_BATCH_STATUSES.includes(payload.status)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid batch status.');
    }
    updates.status = payload.status;
  }
  if (payload.is_date_verified !== undefined) {
    updates.is_date_verified = Boolean(payload.is_date_verified);
    if (updates.is_date_verified) {
      updates.verified_by = actor.id;
      updates.verified_at = new Date().toISOString();
    }
  }

  const nextMfg =
    updates.manufacturing_date !== undefined
      ? updates.manufacturing_date
      : existing.manufacturing_date;
  const nextExp = updates.expiry_date ?? existing.expiry_date;
  if (nextMfg && nextExp < nextMfg) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Expiry date cannot be earlier than manufacturing date.'
    );
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'No valid batch fields provided to update.');
  }

  const { data: updated, error: updateError } = await reqDb
    .from('product_batches')
    .update(updates)
    .eq('id', batchId)
    .select(BATCH_SELECT)
    .single();

  if (updateError) {
    if (updateError.code === '23505') {
      throw new ApiError(409, 'DUPLICATE_BATCH', 'Batch number already exists for this product.');
    }
    throw new ApiError(500, 'BATCH_UPDATE_FAILED', updateError.message);
  }

  await logActivity({
    storeId: updated.store_id,
    userId: actor.id,
    action: 'BATCH_UPDATED',
    entityType: 'product_batch',
    entityId: updated.id,
    details: { updatedFields: Object.keys(updates) },
  });

  return {
    ...updated,
    days_remaining: computeDaysRemaining(updated.expiry_date),
  };
}

export async function adjustBatchStock(reqDb, actor, batchId, payload) {
  if (!isValidUuid(batchId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid batch ID format.');
  }

  const movementType = assertNonEmptyString(payload.movement_type, 'Movement type');
  if (!VALID_MOVEMENT_TYPES.includes(movementType)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `movement_type must be one of: ${VALID_MOVEMENT_TYPES.join(', ')}.`
    );
  }

  const { data: batch, error: fetchError } = await reqDb
    .from('product_batches')
    .select('*, product:products(id, name, unit_price)')
    .eq('id', batchId)
    .maybeSingle();

  if (fetchError) {
    throw new ApiError(500, 'BATCH_LOOKUP_FAILED', fetchError.message);
  }
  if (!batch) {
    throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found or access denied.');
  }

  resolveStoreScope(actor, batch.store_id);

  const daysRemaining = computeDaysRemaining(batch.expiry_date);
  const isExpired = batch.status === 'expired' || daysRemaining < 0;

  if (movementType === 'sold' && isExpired) {
    throw new ApiError(
      400,
      'EXPIRED_BATCH_UNSELLABLE',
      'Expired batches must never be sold. Record disposal or wastage instead.'
    );
  }

  const previousQty = batch.available_quantity;
  let newQty = previousQty;
  let quantityChange = 0;

  if (movementType === 'received') {
    const qty = parsePositiveInteger(payload.quantity, 'Quantity');
    newQty = previousQty + qty;
    quantityChange = qty;
  } else if (movementType === 'adjusted') {
    // For manual count correction, quantity represents the new exact physical count
    const exactQty = parseNonNegativeInteger(payload.quantity, 'New stock quantity');
    newQty = exactQty;
    quantityChange = exactQty - previousQty;
  } else {
    // sold, transferred, wastage, disposed all deduct from available_quantity
    const qty = parsePositiveInteger(payload.quantity, 'Quantity');
    if (qty > previousQty) {
      throw new ApiError(
        400,
        'INSUFFICIENT_STOCK',
        `Cannot deduct ${qty} units; only ${previousQty} available in batch.`
      );
    }
    newQty = previousQty - qty;
    quantityChange = -qty;
  }

  let nextStatus = batch.status;
  if (movementType === 'disposed') {
    nextStatus = newQty === 0 ? 'disposed' : batch.status;
  } else if (newQty === 0 && !isExpired) {
    nextStatus = 'depleted';
  } else if (newQty > 0 && batch.status === 'depleted') {
    nextStatus = deriveInitialBatchStatus(batch.expiry_date, newQty);
  }

  const { data: updatedBatch, error: updateErr } = await reqDb
    .from('product_batches')
    .update({
      available_quantity: newQty,
      status: nextStatus,
    })
    .eq('id', batchId)
    .select(BATCH_SELECT)
    .single();

  if (updateErr) {
    throw new ApiError(500, 'STOCK_ADJUST_FAILED', updateErr.message);
  }

  const { error: moveErr } = await reqDb.from('stock_movements').insert({
    store_id: batch.store_id,
    product_id: batch.product_id,
    batch_id: batch.id,
    movement_type: movementType,
    quantity_change: quantityChange,
    previous_quantity: previousQty,
    new_quantity: newQty,
    reason: payload.reason ? String(payload.reason).trim() : null,
    performed_by: actor.id,
  });

  if (moveErr) {
    throw new ApiError(500, 'MOVEMENT_LOG_FAILED', moveErr.message);
  }

  if ((movementType === 'wastage' || movementType === 'disposed') && quantityChange < 0) {
    const wastageQty = Math.abs(quantityChange);
    const wastageReason = payload.wastage_reason || (isExpired ? 'expired' : 'damaged');
    if (!VALID_WASTAGE_REASONS.includes(wastageReason)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid wastage_reason.');
    }

    const { error: wasteErr } = await reqDb.from('wastage_records').insert({
      store_id: batch.store_id,
      product_id: batch.product_id,
      batch_id: batch.id,
      quantity_wasted: wastageQty,
      unit_price_snapshot: Number(batch.product?.unit_price ?? 0),
      reason: wastageReason,
      notes: payload.reason ? String(payload.reason).trim() : null,
      recorded_by: actor.id,
    });

    if (wasteErr) {
      throw new ApiError(500, 'WASTAGE_RECORD_FAILED', wasteErr.message);
    }
  }

  await logActivity({
    storeId: batch.store_id,
    userId: actor.id,
    action: 'BATCH_STOCK_ADJUSTED',
    entityType: 'product_batch',
    entityId: batch.id,
    details: {
      movement_type: movementType,
      previous_quantity: previousQty,
      new_quantity: newQty,
      quantity_change: quantityChange,
    },
  });

  await triggerBatchAlertsOnChange(reqDb, actor, batch.id, {
    previousQty,
    newQty,
    movementType,
  });

  return {
    ...updatedBatch,
    days_remaining: computeDaysRemaining(updatedBatch.expiry_date),
  };
}

export async function listBatchMovements(reqDb, actor, batchId) {
  if (!isValidUuid(batchId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid batch ID format.');
  }

  const { data: batch, error: batchErr } = await reqDb
    .from('product_batches')
    .select('id, store_id')
    .eq('id', batchId)
    .maybeSingle();

  if (batchErr) {
    throw new ApiError(500, 'BATCH_LOOKUP_FAILED', batchErr.message);
  }
  if (!batch) {
    throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found or access denied.');
  }

  resolveStoreScope(actor, batch.store_id);

  const { data: movements, error } = await reqDb
    .from('stock_movements')
    .select(
      `
      id,
      movement_type,
      quantity_change,
      previous_quantity,
      new_quantity,
      reason,
      created_at,
      performer:profiles (
        id,
        full_name,
        role
      )
    `
    )
    .eq('batch_id', batchId)
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new ApiError(500, 'MOVEMENTS_FETCH_FAILED', error.message);
  }

  return movements || [];
}
