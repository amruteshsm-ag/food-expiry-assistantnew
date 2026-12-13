import { Router } from 'express';
import aiRoutes from './aiRoutes.js';
import alertRoutes from './alertRoutes.js';
import analyticsRoutes from './analyticsRoutes.js';
import authRoutes from './authRoutes.js';
import batchRoutes from './batchRoutes.js';
import expiryRoutes from './expiryRoutes.js';
import healthRoutes from './healthRoutes.js';
import ocrRoutes from './ocrRoutes.js';
import productRoutes from './productRoutes.js';
import storeRoutes from './storeRoutes.js';
import userRoutes from './userRoutes.js';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/stores', storeRoutes);
router.use('/users', userRoutes);
router.use('/products', productRoutes);
router.use('/batches', batchRoutes);
router.use('/expiry', expiryRoutes);
router.use('/ocr', ocrRoutes);
router.use('/alerts', alertRoutes);
router.use('/ai', aiRoutes);
router.use('/analytics', analyticsRoutes);

export default router;
