import {
  getExpiryAlerts,
  performAlertAction,
} from '../services/alertService.js';

export async function handleGetAlerts(req, res, next) {
  try {
    const data = await getExpiryAlerts(req.db, req.user, req.query || {});
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleAlertAction(req, res, next) {
  try {
    const batch = await performAlertAction(
      req.db,
      req.user,
      req.params.batchId,
      req.body?.action
    );
    res.status(200).json({ success: true, data: { batch } });
  } catch (err) {
    next(err);
  }
}
