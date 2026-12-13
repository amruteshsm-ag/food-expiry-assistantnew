import { Router } from 'express';
import {
  handleExportReportCsv,
  handleGetDashboardAnalytics,
  handleGetReport,
} from '../controllers/analyticsController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/dashboard', handleGetDashboardAnalytics);
router.get(
  '/reports',
  requireRole('super_admin', 'store_manager'),
  handleGetReport
);
router.get(
  '/reports/export',
  requireRole('super_admin', 'store_manager'),
  handleExportReportCsv
);

export default router;
