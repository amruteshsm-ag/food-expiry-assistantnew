import { Router } from 'express';
import {
  handleDeleteExpiryRule,
  handleGetFefoOverview,
  handleListExpiryRules,
  handleRecalculateStatuses,
  handleUpsertExpiryRule,
} from '../controllers/expiryController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/fefo', handleGetFefoOverview);
router.post('/recalculate', handleRecalculateStatuses);
router.get('/rules', handleListExpiryRules);
router.put(
  '/rules',
  requireRole('super_admin', 'store_manager'),
  handleUpsertExpiryRule
);
router.delete(
  '/rules/:id',
  requireRole('super_admin', 'store_manager'),
  handleDeleteExpiryRule
);

export default router;
