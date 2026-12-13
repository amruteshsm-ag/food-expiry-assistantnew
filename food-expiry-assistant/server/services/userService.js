import { supabaseAdmin } from '../config/supabase.js';
import { resolveStoreScope } from '../middleware/authMiddleware.js';
import {
  ApiError,
  assertNonEmptyString,
  isValidEmail,
  isValidUuid,
  VALID_ROLES,
} from '../utils/validators.js';
import { logActivity } from './activityLogService.js';

const USER_SELECT = `
  id,
  email,
  full_name,
  role,
  store_id,
  phone,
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

export async function listUsers(actor, { storeId, role, search = '' } = {}) {
  const effectiveStoreId = resolveStoreScope(actor, storeId);

  let query = supabaseAdmin
    .from('profiles')
    .select(USER_SELECT)
    .order('created_at', { ascending: false });

  if (effectiveStoreId) {
    query = query.eq('store_id', effectiveStoreId);
  }

  if (role) {
    if (!VALID_ROLES.includes(role)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid role filter.');
    }
    query = query.eq('role', role);
  }

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    query = query.or(
      `full_name.ilike.%${trimmedSearch}%,email.ilike.%${trimmedSearch}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    throw new ApiError(500, 'USERS_FETCH_FAILED', error.message);
  }

  return data || [];
}

export async function createUser(actor, payload) {
  const email = assertNonEmptyString(payload.email, 'Email').toLowerCase();
  if (!isValidEmail(email)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please provide a valid email address.');
  }

  const fullName = assertNonEmptyString(payload.full_name, 'Full name');
  const password = payload.password;
  if (typeof password !== 'string' || password.length < 8) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Password must be at least 8 characters long.'
    );
  }

  const role = assertNonEmptyString(payload.role, 'Role');
  if (!VALID_ROLES.includes(role)) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      `Role must be one of: ${VALID_ROLES.join(', ')}.`
    );
  }

  // Store managers can only create inventory_staff within their own store
  if (actor.role === 'store_manager' && role !== 'inventory_staff') {
    throw new ApiError(
      403,
      'FORBIDDEN',
      'Store managers can only create Inventory Staff accounts.'
    );
  }

  let targetStoreId = payload.store_id || null;
  if (actor.role === 'store_manager') {
    if (targetStoreId && targetStoreId !== actor.store_id) {
      throw new ApiError(
        403,
        'STORE_ACCESS_DENIED',
        'Store managers can only assign staff to their own store.'
      );
    }
    targetStoreId = actor.store_id;
  }

  if (role !== 'super_admin') {
    if (!targetStoreId || !isValidUuid(targetStoreId)) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'A valid store_id is required for Store Manager and Inventory Staff accounts.'
      );
    }
  } else if (targetStoreId && !isValidUuid(targetStoreId)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid store_id format.');
  }

  if (targetStoreId) {
    const { data: storeExists, error: storeError } = await supabaseAdmin
      .from('stores')
      .select('id, is_active')
      .eq('id', targetStoreId)
      .maybeSingle();

    if (storeError || !storeExists) {
      throw new ApiError(404, 'STORE_NOT_FOUND', 'Assigned store branch was not found.');
    }
    if (!storeExists.is_active) {
      throw new ApiError(400, 'STORE_INACTIVE', 'Cannot assign user to an inactive store.');
    }
  }

  const { data: authData, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

  if (authError || !authData?.user) {
    throw new ApiError(
      400,
      'USER_CREATE_FAILED',
      authError?.message || 'Unable to create auth user.'
    );
  }

  const newUserId = authData.user.id;

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: newUserId,
      email,
      full_name: fullName,
      role,
      store_id: targetStoreId,
      phone: payload.phone ? String(payload.phone).trim() : null,
      is_active: true,
    })
    .select(USER_SELECT)
    .single();

  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(newUserId);
    throw new ApiError(500, 'PROFILE_CREATE_FAILED', profileError.message);
  }

  await logActivity({
    storeId: targetStoreId,
    userId: actor.id,
    action: 'USER_CREATED',
    entityType: 'profile',
    entityId: newUserId,
    details: { email, role, store_id: targetStoreId },
  });

  return profile;
}

export async function updateUser(actor, targetUserId, payload) {
  if (!isValidUuid(targetUserId)) {
    throw new ApiError(400, 'INVALID_ID', 'Invalid user ID format.');
  }

  const { data: existing, error: fetchError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', targetUserId)
    .maybeSingle();

  if (fetchError) {
    throw new ApiError(500, 'USER_LOOKUP_FAILED', fetchError.message);
  }
  if (!existing) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found.');
  }

  if (actor.role === 'store_manager') {
    if (existing.store_id !== actor.store_id || existing.role !== 'inventory_staff') {
      throw new ApiError(
        403,
        'FORBIDDEN',
        'Store managers can only manage Inventory Staff within their own store.'
      );
    }
    if (payload.role !== undefined && payload.role !== existing.role) {
      throw new ApiError(403, 'FORBIDDEN', 'Store managers cannot change user roles.');
    }
    if (payload.store_id !== undefined && payload.store_id !== actor.store_id) {
      throw new ApiError(403, 'FORBIDDEN', 'Store managers cannot reassign staff to another store.');
    }
  }

  if (targetUserId === actor.id && payload.is_active === false) {
    throw new ApiError(400, 'INVALID_ACTION', 'You cannot deactivate your own account.');
  }

  const updates = {};
  if (payload.full_name !== undefined) {
    updates.full_name = assertNonEmptyString(payload.full_name, 'Full name');
  }
  if (payload.phone !== undefined) {
    updates.phone = payload.phone ? String(payload.phone).trim() : null;
  }
  if (payload.is_active !== undefined) {
    updates.is_active = Boolean(payload.is_active);
  }

  if (actor.role === 'super_admin') {
    if (payload.role !== undefined) {
      if (!VALID_ROLES.includes(payload.role)) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid role value.');
      }
      updates.role = payload.role;
    }
    if (payload.store_id !== undefined) {
      if (payload.store_id && !isValidUuid(payload.store_id)) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid store_id format.');
      }
      updates.store_id = payload.store_id || null;
    }
  }

  const nextRole = updates.role ?? existing.role;
  const nextStoreId = updates.store_id !== undefined ? updates.store_id : existing.store_id;
  if (nextRole !== 'super_admin' && !nextStoreId) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Store Manager and Inventory Staff accounts must remain assigned to a store.'
    );
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'No valid fields provided to update.');
  }

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('profiles')
    .update(updates)
    .eq('id', targetUserId)
    .select(USER_SELECT)
    .single();

  if (updateError) {
    throw new ApiError(500, 'USER_UPDATE_FAILED', updateError.message);
  }

  await logActivity({
    storeId: updated.store_id,
    userId: actor.id,
    action: 'USER_UPDATED',
    entityType: 'profile',
    entityId: updated.id,
    details: { updatedFields: Object.keys(updates) },
  });

  return updated;
}
