import { supabaseAdmin, supabasePublic } from '../config/supabase.js';
import {
  ApiError,
  assertNonEmptyString,
  isValidEmail,
} from '../utils/validators.js';

const PROFILE_SELECT = `
  id,
  email,
  full_name,
  role,
  store_id,
  is_active,
  store:stores (
    id,
    code,
    name,
    city
  )
`;

function ensureAuthReady() {
  if (!supabaseAdmin || !supabasePublic) {
    throw new ApiError(
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Supabase credentials are not configured in server/.env.'
    );
  }
}

async function loadActiveProfile(userId) {
  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select(PROFILE_SELECT)
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new ApiError(500, 'PROFILE_LOOKUP_FAILED', error.message);
  }
  if (!profile) {
    throw new ApiError(403, 'PROFILE_NOT_FOUND', 'No profile found for this user.');
  }
  if (!profile.is_active) {
    throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account is inactive.');
  }

  // Ensure single-store assignment if an older admin profile had store_id = null
  if (!profile.store_id) {
    const { data: firstStore } = await supabaseAdmin
      .from('stores')
      .select('id, code, name, city')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (firstStore) {
      await supabaseAdmin
        .from('profiles')
        .update({ store_id: firstStore.id })
        .eq('id', profile.id);
      profile.store_id = firstStore.id;
      profile.store = firstStore;
    }
  }

  return profile;
}

export async function getSetupStatus() {
  ensureAuthReady();

  const { count, error } = await supabaseAdmin
    .from('profiles')
    .select('id', { count: 'exact' })
    .limit(1);

  if (error) {
    throw new ApiError(500, 'SETUP_CHECK_FAILED', error.message);
  }

  return { needsInitialSetup: (count ?? 0) === 0 };
}

export async function setupFirstAccount({ email, password, fullName, storeName }) {
  ensureAuthReady();

  const { count, error: countError } = await supabaseAdmin
    .from('profiles')
    .select('id', { count: 'exact' })
    .limit(1);

  if (countError) {
    throw new ApiError(500, 'SETUP_CHECK_FAILED', countError.message);
  }
  if ((count ?? 0) > 0) {
    throw new ApiError(403, 'SETUP_COMPLETED', 'Account already exists. Please sign in.');
  }

  const cleanEmail = assertNonEmptyString(email, 'Email').toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Enter a valid email address.');
  }
  const cleanName = assertNonEmptyString(fullName, 'Full name');
  if (typeof password !== 'string' || password.length < 8) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters.');
  }

  // Ensure a store exists
  let { data: store } = await supabaseAdmin
    .from('stores')
    .select('id')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!store) {
    const cleanStoreName = storeName?.trim() || 'Main Retail Store';
    const { data: createdStore, error: storeErr } = await supabaseAdmin
      .from('stores')
      .insert({ code: 'STORE-01', name: cleanStoreName, city: '' })
      .select('id')
      .single();

    if (storeErr) {
      throw new ApiError(500, 'STORE_CREATE_FAILED', storeErr.message);
    }
    store = createdStore;
  }

  const { data: createdAuth, error: authErr } =
    await supabaseAdmin.auth.admin.createUser({
      email: cleanEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: cleanName },
    });

  if (authErr || !createdAuth?.user) {
    throw new ApiError(400, 'AUTH_CREATE_FAILED', authErr?.message || 'Unable to create user.');
  }

  const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
    id: createdAuth.user.id,
    email: cleanEmail,
    full_name: cleanName,
    role: 'manager',
    store_id: store.id,
    is_active: true,
  });

  if (profileErr) {
    await supabaseAdmin.auth.admin.deleteUser(createdAuth.user.id);
    throw new ApiError(500, 'PROFILE_CREATE_FAILED', profileErr.message);
  }

  return loginWithPassword({ email: cleanEmail, password });
}

export async function loginWithPassword({ email, password }) {
  ensureAuthReady();

  const cleanEmail = assertNonEmptyString(email, 'Email').toLowerCase();
  if (!isValidEmail(cleanEmail)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please enter a valid email address.');
  }
  if (typeof password !== 'string' || password.length === 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Password is required.');
  }

  const { data, error } = await supabasePublic.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (error || !data?.session || !data?.user) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const user = await loadActiveProfile(data.user.id);

  return {
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    },
    user,
  };
}

export async function refreshUserSession(refreshToken) {
  ensureAuthReady();

  const token = assertNonEmptyString(refreshToken, 'Refresh token');
  const { data, error } = await supabasePublic.auth.refreshSession({
    refresh_token: token,
  });

  if (error || !data?.session || !data?.user) {
    throw new ApiError(401, 'REFRESH_FAILED', 'Session expired. Please sign in again.');
  }

  const user = await loadActiveProfile(data.user.id);
  return {
    session: {
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
    },
    user,
  };
}

export async function updateOwnProfile(user, { fullName, newPassword }) {
  ensureAuthReady();

  if (fullName !== undefined) {
    const cleanName = assertNonEmptyString(fullName, 'Full name');
    const { error } = await supabaseAdmin
      .from('profiles')
      .update({ full_name: cleanName })
      .eq('id', user.id);

    if (error) {
      throw new ApiError(500, 'PROFILE_UPDATE_FAILED', error.message);
    }
  }

  if (newPassword !== undefined && newPassword !== '') {
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Password must be at least 8 characters.');
    }
    const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      password: newPassword,
    });
    if (error) {
      throw new ApiError(400, 'PASSWORD_UPDATE_FAILED', error.message);
    }
  }

  return loadActiveProfile(user.id);
}
