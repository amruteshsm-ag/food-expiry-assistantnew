import {
  deleteBatch,
  listBatches,
  recordBatchSale,
  updateBatch,
} from '../services/batchService.js';

export async function handleListBatches(req, res, next) {
  try {
    const batches = await listBatches(req.db, req.user, {
      productId: req.query.productId || '',
      priority: req.query.priority || '',
      status: req.query.status || 'active_only',
      search: req.query.search || '',
    });
    res.status(200).json({ success: true, data: { batches } });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateBatch(req, res, next) {
  try {
    const batch = await updateBatch(req.db, req.user, req.params.id, req.body || {});
    res.status(200).json({ success: true, data: { batch } });
  } catch (err) {
    next(err);
  }
}

export async function handleRecordSale(req, res, next) {
  try {
    const batch = await recordBatchSale(req.db, req.user, req.params.id, req.body || {});
    res.status(200).json({ success: true, data: { batch } });
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteBatch(req, res, next) {
  try {
    const result = await deleteBatch(req.db, req.user, req.params.id);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
