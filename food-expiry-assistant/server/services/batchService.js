import {
  ApiError,
  assertNonEmptyString,
  assertValidQuantityUnit,
  isValidIsoDate,
  isValidUuid,
  parseNonNegativeNumber,
  parsePositiveNumber,
} from '../utils/validators.js';
import { annotateBatchesWithFefo } from './expiryClassifier.js';

const VALID_SIMPLE_BATCH_STATUSES = ['active', 'reviewed', 'removed', 'wasted'];

const BATCH_SELECT = `
  id,
  product_id,
  store_id,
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
    brand,
    barcode
  )
`;

export async function listBatches(
  reqDb,
  user,
  { productId = '', priority = '', status = 'active_only', search = '' } = {}
) {
  let query = reqDb
    .from('product_batches')
    .select(BATCH_SELECT)
    .eq('store_id', user.store_id)
    .order('expiry_date', { ascending: true });

  if (productId) {
    if (!isValidUuid(productId)) {
      throw new ApiError(400, 'INVALID_ID', 'Invalid productId filter.');
    }
    query = query.eq('product_id', productId);
  }

  if (status === 'active_only') {
    query = query.in('status', ['active', 'reviewed']).gt('quantity', 0);
  } else if (status && status !== 'all') {
    if (!VALID_SIMPLE_BATCH_STATUSES.includes(status)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid batch status filter.');
    }
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) {
    throw new ApiError(500, 'BATCHES_FETCH_FAILED', error.message);
  }

  let annotated = annotateBatchesWithFefo(data || []);

  if (priority && ['Expired', 'Urgent', 'Warning', 'Safe'].includes(priority)) {
    annotated = annotated.filter((b) => b.priority === priority);
  }

  const cleanSearch = search.trim().toLowerCase();
  if (cleanSearch) {
    annotated = annotated.filter(
      (b) =>
        b.batch_number.toLowerCase().includes(cleanSearch) ||
        (b.product?.product_name || '').toLowerCase().includes(cleanSearch) ||
        (b.product?.brand || '').toLowerCase().includes(cleanSearch)
    );
  }

  return annotated;
}

export async function updateBatch(reqDb, user, batchId, payload) {
  if (!isValidUuid(batchId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid batch ID.');
  }

  const { data: existing, error: fetchErr } = await reqDb
    .from('product_batches')
    .select('*')
    .eq('id', batchId)
    .eq('store_id', user.store_id)
    .maybeSingle();

  if (fetchErr) throw new ApiError(500, 'BATCH_LOOKUP_FAILED', fetchErr.message);
  if (!existing) throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found.');

  const updates = {};

  if (payload.batch_number !== undefined) {
    updates.batch_number = assertNonEmptyString(
      payload.batch_number,
      'Batch number'
    ).toUpperCase();
  }

  if (payload.expiry_date !== undefined) {
    if (!isValidIsoDate(payload.expiry_date)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Expiry date must be YYYY-MM-DD.');
    }
    updates.expiry_date = payload.expiry_date;
  }

  if (payload.quantity !== undefined) {
    updates.quantity = Math.round(parseNonNegativeNumber(payload.quantity, 'Quantity') * 100) / 100;
  }

  if (payload.quantity_unit !== undefined) {
    updates.quantity_unit = assertValidQuantityUnit(payload.quantity_unit);
  }

  if (payload.status !== undefined) {
    if (!VALID_SIMPLE_BATCH_STATUSES.includes(payload.status)) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        `Status must be one of: ${VALID_SIMPLE_BATCH_STATUSES.join(', ')}.`
      );
    }
    updates.status = payload.status;
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'No valid batch fields provided to update.');
  }

  const { data: updated, error: updErr } = await reqDb
    .from('product_batches')
    .update(updates)
    .eq('id', batchId)
    .eq('store_id', user.store_id)
    .select(BATCH_SELECT)
    .single();

  if (updErr) {
    if (updErr.code === '23505') {
      throw new ApiError(409, 'DUPLICATE_BATCH', 'Batch number already exists for this product.');
    }
    throw new ApiError(500, 'BATCH_UPDATE_FAILED', updErr.message);
  }

  return annotateBatchesWithFefo([updated])[0];
}

export async function recordBatchSale(reqDb, user, batchId, payload) {
  if (!isValidUuid(batchId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid batch ID.');
  }

  const soldQty = parsePositiveNumber(payload.quantity, 'Sold quantity');

  const { data: existing, error: fetchErr } = await reqDb
    .from('product_batches')
    .select('*')
    .eq('id', batchId)
    .eq('store_id', user.store_id)
    .maybeSingle();

  if (fetchErr) throw new ApiError(500, 'BATCH_LOOKUP_FAILED', fetchErr.message);
  if (!existing) throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found.');

  const evaluated = annotateBatchesWithFefo([existing])[0];
  if (evaluated.is_expired) {
    throw new ApiError(
      400,
      'EXPIRED_BATCH_UNSELLABLE',
      'Expired stock cannot be sold. Mark it as Removed or Wasted instead.'
    );
  }

  if (soldQty > evaluated.quantity) {
    throw new ApiError(
      400,
      'INSUFFICIENT_STOCK',
      `Cannot sell ${soldQty} ${evaluated.quantity_unit}; only ${evaluated.quantity} ${evaluated.quantity_unit} left.`
    );
  }

  const nextQty = Math.round((evaluated.quantity - soldQty) * 100) / 100;
  const { data: updated, error: updErr } = await reqDb
    .from('product_batches')
    .update({ quantity: nextQty })
    .eq('id', batchId)
    .eq('store_id', user.store_id)
    .select(BATCH_SELECT)
    .single();

  if (updErr) throw new ApiError(500, 'BATCH_SALE_FAILED', updErr.message);

  return annotateBatchesWithFefo([updated])[0];
}

export async function deleteBatch(reqDb, user, batchId) {
  if (!isValidUuid(batchId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid batch ID.');
  }

  const { data, error } = await reqDb
    .from('product_batches')
    .delete()
    .eq('id', batchId)
    .eq('store_id', user.store_id)
    .select('id')
    .maybeSingle();

  if (error) throw new ApiError(500, 'BATCH_DELETE_FAILED', error.message);
  if (!data) throw new ApiError(404, 'BATCH_NOT_FOUND', 'Batch not found.');

  return { deleted: true, id: batchId };
}
