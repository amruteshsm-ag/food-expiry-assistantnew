import { Router } from 'express';
import {
  handleConfirmSaveOcr,
  handleScanLabel,
} from '../controllers/ocrController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { uploadLabelMiddleware } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(requireAuth);

router.post('/scan', uploadLabelMiddleware, handleScanLabel);
router.post('/save', handleConfirmSaveOcr);

export default router;
