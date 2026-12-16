import { Router } from 'express';
import {
  handleGetMe,
  handleLogin,
  handleRefresh,
  handleSetupAccount,
  handleSetupStatus,
  handleUpdateMe,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { authRateLimiter } from '../middleware/securityMiddleware.js';

const router = Router();

router.get('/setup-status', handleSetupStatus);
router.post('/setup', authRateLimiter, handleSetupAccount);
router.post('/login', authRateLimiter, handleLogin);
router.post('/refresh', authRateLimiter, handleRefresh);
router.get('/me', requireAuth, handleGetMe);
router.patch('/me', requireAuth, handleUpdateMe);

export default router;
