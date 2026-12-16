import { getSimpleDashboard } from '../services/dashboardService.js';

export async function handleGetDashboard(req, res, next) {
  try {
    const data = await getSimpleDashboard(req.db, req.user);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
