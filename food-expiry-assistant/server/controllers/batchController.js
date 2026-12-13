import {
  adjustBatchStock,
  createBatch,
  listBatches,
  listBatchMovements,
  updateBatch,
} from '../services/batchService.js';

export async function handleListBatches(req, res, next) {
  try {
    const result = await listBatches(req.db, req.user, {
      storeId: req.query.storeId,
      productId: req.query.productId,
      status: req.query.status || '',
      search: req.query.search || '',
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateBatch(req, res, next) {
  try {
    const batch = await createBatch(req.db, req.user, req.body || {});
    res.status(201).json({ success: true, data: { batch } });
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

export async function handleAdjustBatchStock(req, res, next) {
  try {
    const batch = await adjustBatchStock(req.db, req.user, req.params.id, req.body || {});
    res.status(200).json({ success: true, data: { batch } });
  } catch (err) {
    next(err);
  }
}

export async function handleListBatchMovements(req, res, next) {
  try {
    const movements = await listBatchMovements(req.db, req.user, req.params.id);
    res.status(200).json({ success: true, data: { movements } });
  } catch (err) {
    next(err);
  }
}
