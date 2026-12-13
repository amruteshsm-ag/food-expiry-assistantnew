import { supabaseAdmin } from '../config/supabase.js';
import {
  ApiError,
  assertNonEmptyString,
  isValidUuid,
  VALID_STORE_TYPES,
} from '../utils/validators.js';
import { logActivity } from './activityLogService.js';

export async function listStores(reqDb, user, { includeInactive = false, search = '' } = {}) {
  let query = reqDb
    .from('stores')
    .select('id, code, name, store_type, city, state, address, is_active, created_at, updated_at')
    .order('name', { ascending: true });

  if (user.role !== 'super_admin') {
    query = query.eq('id', user.store_id);
  } else if (!includeInactive) {
    query = query.eq('is_active', true);
  }

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    query = query.or(
      `name.ilike.%${trimmedSearch}%,code.ilike.%${trimmedSearch}%,city.ilike.%${trimmedSearch}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    throw new ApiError(500, 'STORES_FETCH_FAILED', error.message);
  }

  return data || [];
}

export async function getStoreById(reqDb, storeId) {
  if (!isValidUuid(storeId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid store ID format.');
  }

  const { data, error } = await reqDb
    .from('stores')
    .select('id, code, name, store_type, city, state, address, is_active, created_at, updated_at')
    .eq('id', storeId)
    .maybeSingle();

  if (error) {
    throw new ApiError(500, 'STORE_FETCH_FAILED', error.message);
  }
  if (!data) {
    throw new ApiError(404, 'STORE_NOT_FOUND', 'Store branch not found or access denied.');
  }

  return data;
}

export async function createStore(actor, payload) {
  const code = assertNonEmptyString(payload.code, 'Store code').toUpperCase();
  const name = assertNonEmptyString(payload.name, 'Store name');
  const storeType = assertNonEmptyString(payload.store_type, 'Store type');
  const city = assertNonEmptyString(payload.city, 'City');
  const state = assertNonEmptyString(payload.state, 'State');
  const address = payload.address ? String(payload.address).trim() : null;

  if (!VALID_STORE_TYPES.includes(storeType)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `store_type must be one of: ${VALID_STORE_TYPES.join(', ')}.`
    );
  }

  const { data, error } = await supabaseAdmin
    .from('stores')
    .insert({
      code,
      name,
      store_type: storeType,
      city,
      state,
      address,
      is_active: true,
    })
    .select()
    .single();

  if (error) {
    if (error.code === '23505') {
      throw new ApiError(409, 'DUPLICATE_STORE_CODE', `Store code "${code}" already exists.`);
    }
    throw new ApiError(500, 'STORE_CREATE_FAILED', error.message);
  }

  await logActivity({
    storeId: data.id,
    userId: actor.id,
    action: 'STORE_CREATED',
    entityType: 'store',
    entityId: data.id,
    details: { code: data.code, name: data.name },
  });

  return data;
}

export async function updateStore(actor, storeId, payload) {
  if (!isValidUuid(storeId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid store ID format.');
  }

  const updates = {};
  if (payload.code !== undefined) {
    updates.code = assertNonEmptyString(payload.code, 'Store code').toUpperCase();
  }
  if (payload.name !== undefined) {
    updates.name = assertNonEmptyString(payload.name, 'Store name');
  }
  if (payload.store_type !== undefined) {
    if (!VALID_STORE_TYPES.includes(payload.store_type)) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        `store_type must be one of: ${VALID_STORE_TYPES.join(', ')}.`
      );
    }
    updates.store_type = payload.store_type;
  }
  if (payload.city !== undefined) {
    updates.city = assertNonEmptyString(payload.city, 'City');
  }
  if (payload.state !== undefined) {
    updates.state = assertNonEmptyString(payload.state, 'State');
  }
  if (payload.address !== undefined) {
    updates.address = payload.address ? String(payload.address).trim() : null;
  }
  if (payload.is_active !== undefined) {
    updates.is_active = Boolean(payload.is_active);
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'No valid store fields provided to update.');
  }

  const { data, error } = await supabaseAdmin
    .from('stores')
    .update(updates)
    .eq('id', storeId)
    .select()
    .maybeSingle();

  if (error) {
    if (error.code === '23505') {
      throw new ApiError(409, 'DUPLICATE_STORE_CODE', 'Store code already exists.');
    }
    throw new ApiError(500, 'STORE_UPDATE_FAILED', error.message);
  }
  if (!data) {
    throw new ApiError(404, 'STORE_NOT_FOUND', 'Store branch not found.');
  }

  await logActivity({
    storeId: data.id,
    userId: actor.id,
    action: 'STORE_UPDATED',
    entityType: 'store',
    entityId: data.id,
    details: { updatedFields: Object.keys(updates) },
  });

  return data;
}
