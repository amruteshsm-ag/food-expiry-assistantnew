import { Router } from 'express';
import { handleAiChat, handleGetAiStatus } from '../controllers/aiController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/status', handleGetAiStatus);
router.post('/chat', handleAiChat);

export default router;
