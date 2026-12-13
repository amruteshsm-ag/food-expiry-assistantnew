import { supabaseAdmin, supabasePublic } from '../config/supabase.js';
import {
  ApiError,
  assertNonEmptyString,
  isValidEmail,
} from '../utils/validators.js';
import { logActivity } from './activityLogService.js';

const PROFILE_SELECT = `
  id,
  email,
  full_name,
  role,
  store_id,
  phone,
  is_active,
  created_at,
  store:stores (
    id,
    code,
    name,
    store_type,
    city,
    state,
    is_active
  )
`;

function ensureSupabaseAuthReady() {
  if (!supabaseAdmin || !supabasePublic) {
    throw new ApiError(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Supabase URL, anon key, and service role key must be configured in server/.env.'
    );
  }
}

async function fetchActiveProfile(userId) {
  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select(PROFILE_SELECT)
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new ApiError(500, 'PROFILE_LOOKUP_FAILED', error.message);
  }
  if (!profile) {
    throw new ApiError(
      403,
      'PROFILE_NOT_FOUND',
      'Your account does not have a retail profile yet. Contact a Super Admin.'
    );
  }
  if (!profile.is_active) {
    throw new ApiError(
      403,
      'ACCOUNT_DISABLED',
      'This account is inactive. Contact an administrator.'
    );
  }
  if (profile.role !== 'super_admin' && !profile.store_id) {
    throw new ApiError(
      403,
      'STORE_NOT_ASSIGNED',
      'No store is assigned to this account. Contact a Super Admin.'
    );
  }

  return profile;
}

export async function getSetupStatus() {
  ensureSupabaseAuthReady();

  const { count, error } = await supabaseAdmin
    .from('profiles')
    .select('id', { count: 'exact' })
    .limit(1);

  if (error) {
    if (error.code === 'PGRST205' || error.message?.includes('schema cache')) {
      throw new ApiError(
        503,
        'SCHEMA_NOT_APPLIED',
        'Database tables are not created yet. Run supabase/001_initial_schema.sql in your Supabase SQL Editor.'
      );
    }
    throw new ApiError(500, 'SETUP_CHECK_FAILED', error.message);
  }

  return {
    needsInitialSetup: (count ?? 0) === 0,
  };
}

export async function bootstrapFirstAdmin({ email, password, fullName, phone }) {
  ensureSupabaseAuthReady();

  const { count, error: countError } = await supabaseAdmin
    .from('profiles')
    .select('id', { count: 'exact' })
    .limit(1);

  if (countError) {
    if (countError.code === 'PGRST205' || countError.message?.includes('schema cache')) {
      throw new ApiError(
        503,
        'SCHEMA_NOT_APPLIED',
        'Database tables are not created yet. Run supabase/001_initial_schema.sql in your Supabase SQL Editor.'
      );
    }
    throw new ApiError(500, 'SETUP_CHECK_FAILED', countError.message);
  }
  if ((count ?? 0) > 0) {
    throw new ApiError(
      403,
      'SETUP_ALREADY_COMPLETED',
      'Initial Super Admin setup has already been completed. Please sign in.'
    );
  }

  const normalizedEmail = assertNonEmptyString(email, 'Email').toLowerCase();
  if (!isValidEmail(normalizedEmail)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please provide a valid email address.');
  }
  const cleanName = assertNonEmptyString(fullName, 'Full name');
  if (typeof password !== 'string' || password.length < 8) {
    throw new ApiError(
      400,
      'VALIDATION_ERROR',
      'Password must be at least 8 characters long.'
    );
  }

  const { data: createdAuth, error: authCreateError } =
    await supabaseAdmin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: cleanName },
    });

  if (authCreateError || !createdAuth?.user) {
    throw new ApiError(
      400,
      'AUTH_CREATE_FAILED',
      authCreateError?.message || 'Unable to create Super Admin auth user.'
    );
  }

  const userId = createdAuth.user.id;
  const { error: profileInsertError } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: userId,
      email: normalizedEmail,
      full_name: cleanName,
      role: 'super_admin',
      store_id: null,
      phone: phone ? String(phone).trim() : null,
      is_active: true,
    });

  if (profileInsertError) {
    await supabaseAdmin.auth.admin.deleteUser(userId);
    throw new ApiError(500, 'PROFILE_CREATE_FAILED', profileInsertError.message);
  }

  await logActivity({
    userId,
    action: 'BOOTSTRAP_SUPER_ADMIN',
    entityType: 'profile',
    entityId: userId,
    details: { email: normalizedEmail },
  });

  return loginWithPassword({ email: normalizedEmail, password });
}

export async function loginWithPassword({ email, password }) {
  ensureSupabaseAuthReady();

  const normalizedEmail = assertNonEmptyString(email, 'Email').toLowerCase();
  if (!isValidEmail(normalizedEmail)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please enter a valid email address.');
  }
  if (typeof password !== 'string' || password.length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Password is required.');
  }

  const { data, error } = await supabasePublic.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error || !data?.session || !data?.user) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const profile = await fetchActiveProfile(data.user.id);

  await logActivity({
    storeId: profile.store_id,
    userId: profile.id,
    action: 'USER_LOGIN',
    entityType: 'profile',
    entityId: profile.id,
    details: { role: profile.role },
  });

  return {
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    },
    user: profile,
  };
}

export async function refreshUserSession(refreshToken) {
  ensureSupabaseAuthReady();

  const token = assertNonEmptyString(refreshToken, 'Refresh token');
  const { data, error } = await supabasePublic.auth.refreshSession({
    refresh_token: token,
  });

  if (error || !data?.session || !data?.user) {
    throw new ApiError(401, 'REFRESH_FAILED', 'Session expired. Please sign in again.');
  }

  const profile = await fetchActiveProfile(data.user.id);

  return {
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    },
    user: profile,
  };
}

export async function updateOwnProfile(user, { fullName, phone, newPassword }) {
  ensureSupabaseAuthReady();

  const updates = {};
  if (fullName !== undefined) {
    updates.full_name = assertNonEmptyString(fullName, 'Full name');
  }
  if (phone !== undefined) {
    updates.phone = phone ? String(phone).trim() : null;
  }

  if (Object.keys(updates).length > 0) {
    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update(updates)
      .eq('id', user.id);

    if (updateError) {
      throw new ApiError(500, 'PROFILE_UPDATE_FAILED', updateError.message);
    }
  }

  if (newPassword !== undefined && newPassword !== '') {
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      throw new ApiError(
        400,
        'VALIDATION_ERROR',
        'New password must be at least 8 characters long.'
      );
    }

    const { error: pwdError } = await supabaseAdmin.auth.admin.updateUserById(
      user.id,
      { password: newPassword }
    );
    if (pwdError) {
      throw new ApiError(400, 'PASSWORD_UPDATE_FAILED', pwdError.message);
    }
  }

  await logActivity({
    storeId: user.store_id,
    userId: user.id,
    action: 'PROFILE_UPDATED',
    entityType: 'profile',
    entityId: user.id,
    details: { updatedFields: Object.keys(updates), passwordChanged: Boolean(newPassword) },
  });

  return fetchActiveProfile(user.id);
}
