import {
  createStore,
  getStoreById,
  listStores,
  updateStore,
} from '../services/storeService.js';

export async function handleListStores(req, res, next) {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const search = req.query.search || '';
    const stores = await listStores(req.db, req.user, { includeInactive, search });
    res.status(200).json({ success: true, data: { stores } });
  } catch (err) {
    next(err);
  }
}

export async function handleGetStore(req, res, next) {
  try {
    const store = await getStoreById(req.db, req.params.id);
    res.status(200).json({ success: true, data: { store } });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateStore(req, res, next) {
  try {
    const store = await createStore(req.user, req.body || {});
    res.status(201).json({ success: true, data: { store } });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateStore(req, res, next) {
  try {
    const store = await updateStore(req.user, req.params.id, req.body || {});
    res.status(200).json({ success: true, data: { store } });
  } catch (err) {
    next(err);
  }
}
