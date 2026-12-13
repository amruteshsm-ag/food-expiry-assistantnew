import { Router } from 'express';
import {
  handleAdjustBatchStock,
  handleCreateBatch,
  handleListBatches,
  handleListBatchMovements,
  handleUpdateBatch,
} from '../controllers/batchController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', handleListBatches);
router.post('/', handleCreateBatch);
router.patch('/:id', handleUpdateBatch);
router.post('/:id/adjust', handleAdjustBatchStock);
router.get('/:id/movements', handleListBatchMovements);

export default router;
