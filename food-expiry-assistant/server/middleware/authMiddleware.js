import { createUserSupabaseClient, supabaseAdmin } from '../config/supabase.js';
import { ApiError } from '../utils/validators.js';

export async function requireAuth(req, _res, next) {
  try {
    if (!supabaseAdmin) {
      throw new ApiError(
        503,
        'SUPABASE_NOT_CONFIGURED',
        'Supabase credentials are not configured.'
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
        is_active,
        store:stores (
          id,
          code,
          name,
          city
        )
      `
      )
      .eq('id', authData.user.id)
      .maybeSingle();

    if (profileError) {
      throw new ApiError(500, 'PROFILE_LOOKUP_FAILED', profileError.message);
    }
    if (!profile) {
      throw new ApiError(403, 'PROFILE_NOT_FOUND', 'User profile not found.');
    }
    if (!profile.is_active) {
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'User account is inactive.');
    }
    if (!profile.store_id) {
      throw new ApiError(
        403,
        'STORE_NOT_ASSIGNED',
        'No store is assigned to this account.'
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
