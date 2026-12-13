import { Router } from 'express';
import {
  handleSaveVerifiedBatch,
  handleScanLabel,
} from '../controllers/ocrController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { uploadLabelMiddleware } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(requireAuth);

router.post('/scan', uploadLabelMiddleware, handleScanLabel);
router.post('/save-batch', handleSaveVerifiedBatch);

export default router;
