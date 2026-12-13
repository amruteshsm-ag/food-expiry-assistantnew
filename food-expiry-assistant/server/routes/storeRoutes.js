import { Router } from 'express';
import {
  handleCreateStore,
  handleGetStore,
  handleListStores,
  handleUpdateStore,
} from '../controllers/storeController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', handleListStores);
router.get('/:id', handleGetStore);
router.post('/', requireRole('super_admin'), handleCreateStore);
router.patch('/:id', requireRole('super_admin'), handleUpdateStore);

export default router;
