import { Router } from 'express';
import {
  handleDeleteBatch,
  handleListBatches,
  handleRecordSale,
  handleUpdateBatch,
} from '../controllers/batchController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', handleListBatches);
router.patch('/:id', handleUpdateBatch);
router.post('/:id/sell', handleRecordSale);
router.delete('/:id', handleDeleteBatch);

export default router;
