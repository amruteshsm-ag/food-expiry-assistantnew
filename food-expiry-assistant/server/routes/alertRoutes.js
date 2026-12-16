import { Router } from 'express';
import {
  handleAlertAction,
  handleGetAlerts,
} from '../controllers/alertController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', handleGetAlerts);
router.patch('/:batchId/action', handleAlertAction);

export default router;
