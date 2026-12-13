import { saveVerifiedOcrBatch, scanProductLabel } from '../services/ocrService.js';

export async function handleScanLabel(req, res, next) {
  try {
    const result = await scanProductLabel(req.user, req.file);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleSaveVerifiedBatch(req, res, next) {
  try {
    const batch = await saveVerifiedOcrBatch(req.db, req.user, req.body || {});
    res.status(201).json({ success: true, data: { batch } });
  } catch (err) {
    next(err);
  }
}
