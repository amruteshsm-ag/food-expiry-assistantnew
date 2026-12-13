import {
  bootstrapFirstAdmin,
  getSetupStatus,
  loginWithPassword,
  refreshUserSession,
  updateOwnProfile,
} from '../services/authService.js';
import { logActivity } from '../services/activityLogService.js';

export async function handleSetupStatus(_req, res, next) {
  try {
    const status = await getSetupStatus();
    res.status(200).json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
}

export async function handleBootstrapAdmin(req, res, next) {
  try {
    const result = await bootstrapFirstAdmin(req.body || {});
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleLogin(req, res, next) {
  try {
    const result = await loginWithPassword(req.body || {});
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleRefresh(req, res, next) {
  try {
    const result = await refreshUserSession(req.body?.refresh_token);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleLogout(req, res, next) {
  try {
    if (req.user) {
      await logActivity({
        storeId: req.user.store_id,
        userId: req.user.id,
        action: 'USER_LOGOUT',
        entityType: 'profile',
        entityId: req.user.id,
      });
    }
    res.status(200).json({ success: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
}

export function handleGetMe(req, res) {
  res.status(200).json({ success: true, data: { user: req.user } });
}

export async function handleUpdateMe(req, res, next) {
  try {
    const updatedUser = await updateOwnProfile(req.user, req.body || {});
    res.status(200).json({ success: true, data: { user: updatedUser } });
  } catch (err) {
    next(err);
  }
}
