import { Router } from 'express';
import {
  handleListAlerts,
  handleSyncAlerts,
  handleUpdateAlertStatus,
} from '../controllers/alertController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', handleListAlerts);
router.post('/sync', handleSyncAlerts);
router.patch('/:id', handleUpdateAlertStatus);

export default router;
