import { Router } from 'express';
import {
  handleBootstrapAdmin,
  handleGetMe,
  handleLogin,
  handleLogout,
  handleRefresh,
  handleSetupStatus,
  handleUpdateMe,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/setup-status', handleSetupStatus);
router.post('/bootstrap', handleBootstrapAdmin);
router.post('/login', handleLogin);
router.post('/refresh', handleRefresh);
router.post('/logout', requireAuth, handleLogout);
router.get('/me', requireAuth, handleGetMe);
router.patch('/me', requireAuth, handleUpdateMe);

export default router;
