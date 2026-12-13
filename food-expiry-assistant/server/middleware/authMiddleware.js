import { createUserSupabaseClient, supabaseAdmin } from '../config/supabase.js';
import { ApiError } from '../utils/validators.js';

/**
 * Verifies the Bearer JWT with Supabase Auth, loads the user's active profile
 * and assigned store, and attaches req.user and req.db (RLS-scoped client).
 */
export async function requireAuth(req, _res, next) {
  try {
    if (!supabaseAdmin) {
      throw new ApiError(
        503,
        'SUPABASE_NOT_CONFIGURED',
        'Supabase backend credentials are not configured.'
      );
    }

    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication token is missing.');
    }

    const accessToken = match[1].trim();
    const { data: authData, error: authError } =
      await supabaseAdmin.auth.getUser(accessToken);

    if (authError || !authData?.user) {
      throw new ApiError(401, 'INVALID_TOKEN', 'Session is invalid or expired.');
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select(
        `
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
      `
      )
      .eq('id', authData.user.id)
      .maybeSingle();

    if (profileError) {
      throw new ApiError(500, 'PROFILE_LOOKUP_FAILED', profileError.message);
    }

    if (!profile) {
      throw new ApiError(
        403,
        'PROFILE_NOT_FOUND',
        'No user profile is linked to this account. Contact a Super Admin.'
      );
    }

    if (!profile.is_active) {
      throw new ApiError(
        403,
        'ACCOUNT_DISABLED',
        'Your user account is inactive. Contact an administrator.'
      );
    }

    if (profile.role !== 'super_admin' && !profile.store_id) {
      throw new ApiError(
        403,
        'STORE_NOT_ASSIGNED',
        'No store branch is assigned to your account. Contact a Super Admin.'
      );
    }

    req.user = profile;
    req.accessToken = accessToken;
    req.db = createUserSupabaseClient(accessToken);
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Restricts route access to users matching one of the allowed roles.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'UNAUTHORIZED', 'Authentication required.'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ApiError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action.'
        )
      );
    }
    return next();
  };
}

/**
 * Resolves the effective store_id for queries/writes, preventing non-super-admins
 * from reading or mutating another store's data.
 */
export function resolveStoreScope(user, requestedStoreId) {
  if (user.role === 'super_admin') {
    return requestedStoreId || null;
  }

  if (requestedStoreId && requestedStoreId !== user.store_id) {
    throw new ApiError(
      403,
      'STORE_ACCESS_DENIED',
      'You are only permitted to access your assigned store.'
    );
  }

  return user.store_id;
}
