import { Router } from 'express';
import {
  handleCreateProduct,
  handleDeleteProduct,
  handleGetProduct,
  handleListProducts,
  handleUpdateProduct,
} from '../controllers/productController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth);

router.get('/', handleListProducts);
router.get('/:id', handleGetProduct);
router.post('/', handleCreateProduct);
router.patch('/:id', handleUpdateProduct);
router.delete('/:id', requireRole('super_admin', 'store_manager'), handleDeleteProduct);

export default router;
