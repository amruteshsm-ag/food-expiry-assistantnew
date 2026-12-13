import {
  createProduct,
  deleteProduct,
  getProductById,
  listProducts,
  updateProduct,
} from '../services/productService.js';

export async function handleListProducts(req, res, next) {
  try {
    const result = await listProducts(req.db, req.user, {
      storeId: req.query.storeId,
      category: req.query.category || '',
      storageType: req.query.storageType || '',
      search: req.query.search || '',
      includeInactive: req.query.includeInactive === 'true',
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleGetProduct(req, res, next) {
  try {
    const product = await getProductById(req.db, req.params.id);
    res.status(200).json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateProduct(req, res, next) {
  try {
    const product = await createProduct(req.db, req.user, req.body || {});
    res.status(201).json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateProduct(req, res, next) {
  try {
    const product = await updateProduct(req.db, req.user, req.params.id, req.body || {});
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
