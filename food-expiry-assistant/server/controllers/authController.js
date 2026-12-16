import {
  getSetupStatus,
  loginWithPassword,
  refreshUserSession,
  setupFirstAccount,
  updateOwnProfile,
} from '../services/authService.js';

export async function handleSetupStatus(_req, res, next) {
  try {
    const status = await getSetupStatus();
    res.status(200).json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
}

export async function handleSetupAccount(req, res, next) {
  try {
    const result = await setupFirstAccount(req.body || {});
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

export function handleGetMe(req, res) {
  res.status(200).json({ success: true, data: { user: req.user } });
}

export async function handleUpdateMe(req, res, next) {
  try {
    const user = await updateOwnProfile(req.user, req.body || {});
    res.status(200).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}
