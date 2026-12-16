import { Router } from 'express';
import aiRoutes from './aiRoutes.js';
import alertRoutes from './alertRoutes.js';
import authRoutes from './authRoutes.js';
import batchRoutes from './batchRoutes.js';
import dashboardRoutes from './dashboardRoutes.js';
import healthRoutes from './healthRoutes.js';
import inventoryRoutes from './inventoryRoutes.js';
import ocrRoutes from './ocrRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/batches', batchRoutes);
router.use('/ocr', ocrRoutes);
router.use('/alerts', alertRoutes);
router.use('/ai', aiRoutes);

export default router;
