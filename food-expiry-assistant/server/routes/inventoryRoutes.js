import { Router } from 'express';
import {
  handleAddBatch,
  handleDeleteProduct,
  handleListInventory,
  handleQuickAdd,
  handleUpdateProduct,
} from '../controllers/inventoryController.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', handleListInventory);
router.post('/quick-add', handleQuickAdd);
router.post('/products/:id/batches', handleAddBatch);
router.patch('/products/:id', handleUpdateProduct);
router.delete('/products/:id', handleDeleteProduct);

export default router;
