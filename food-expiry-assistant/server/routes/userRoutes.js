import { Router } from 'express';
import {
  handleCreateUser,
  handleListUsers,
  handleUpdateUser,
} from '../controllers/userController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);
router.use(requireRole('super_admin', 'store_manager'));

router.get('/', handleListUsers);
router.post('/', handleCreateUser);
router.patch('/:id', handleUpdateUser);

export default router;
