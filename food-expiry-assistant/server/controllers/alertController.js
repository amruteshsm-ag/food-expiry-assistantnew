import {
  listAlerts,
  syncExpiryAlerts,
  updateAlertStatus,
} from '../services/alertService.js';

export async function handleListAlerts(req, res, next) {
  try {
    const result = await listAlerts(req.db, req.user, {
      storeId: req.query.storeId,
      status: req.query.status || 'open',
      priority: req.query.priority || '',
      alertType: req.query.alertType || '',
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleSyncAlerts(req, res, next) {
  try {
    const result = await syncExpiryAlerts(req.db, req.user, {
      storeId: req.body?.store_id || req.query.storeId,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateAlertStatus(req, res, next) {
  try {
    const alert = await updateAlertStatus(req.db, req.user, req.params.id, {
      status: req.body?.status,
    });
    res.status(200).json({ success: true, data: { alert } });
  } catch (err) {
    next(err);
  }
}
