import {
  confirmAndSaveOcrProduct,
  scanProductLabel,
} from '../services/ocrService.js';

export async function handleScanLabel(req, res, next) {
  try {
    const data = await scanProductLabel(req.db, req.user, req.file);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleConfirmSaveOcr(req, res, next) {
  try {
    const data = await confirmAndSaveOcrProduct(req.db, req.user, req.body || {});
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}
