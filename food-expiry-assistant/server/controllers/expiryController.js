import {
  deleteExpiryRule,
  getFefoOverview,
  listExpiryRules,
  recalculateBatchStatuses,
  upsertExpiryRule,
} from '../services/expiryService.js';

export async function handleGetFefoOverview(req, res, next) {
  try {
    const includeNormal = req.query.includeNormal !== 'false';
    const data = await getFefoOverview(req.db, req.user, {
      storeId: req.query.storeId,
      category: req.query.category || '',
      priority: req.query.priority || '',
      includeNormal,
    });
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function handleRecalculateStatuses(req, res, next) {
  try {
    const result = await recalculateBatchStatuses(req.db, req.user, {
      storeId: req.body?.store_id || req.query.storeId,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function handleListExpiryRules(req, res, next) {
  try {
    const rules = await listExpiryRules(req.db, req.user, {
      storeId: req.query.storeId,
    });
    res.status(200).json({ success: true, data: { rules } });
  } catch (err) {
    next(err);
  }
}

export async function handleUpsertExpiryRule(req, res, next) {
  try {
    const rule = await upsertExpiryRule(req.db, req.user, req.body || {});
    res.status(200).json({ success: true, data: { rule } });
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteExpiryRule(req, res, next) {
  try {
    const result = await deleteExpiryRule(req.db, req.user, req.params.id);
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}
