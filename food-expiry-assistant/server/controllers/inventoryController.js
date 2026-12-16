import {
  addBatchToProduct,
  deleteProduct,
  listInventory,
  quickAddEntry,
  updateProduct,
} from '../services/inventoryService.js';

export async function handleListInventory(req, res, next) {
  try {
    const products = await listInventory(req.db, req.user, {
      search: req.query.search || '',
      category: req.query.category || '',
    });
    res.status(200).json({ success: true, data: { products } });
  } catch (err) {
    next(err);
  }
}

export async function handleQuickAdd(req, res, next) {
  try {
    const result = await quickAddEntry(req.db, req.user, req.body || {});
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleAddBatch(req, res, next) {
  try {
    const result = await addBatchToProduct(
      req.db,
      req.user,
      req.params.id,
      req.body || {}
    );
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateProduct(req, res, next) {
  try {
    const product = await updateProduct(
      req.db,
      req.user,
      req.params.id,
      req.body || {}
    );
    res.status(200).json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteProduct(req, res, next) {
  try {
    const result = await deleteProduct(req.db, req.user, req.params.id);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
