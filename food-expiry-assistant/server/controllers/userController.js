import { createUser, listUsers, updateUser } from '../services/userService.js';

export async function handleListUsers(req, res, next) {
  try {
    const users = await listUsers(req.user, {
      storeId: req.query.storeId,
      role: req.query.role,
      search: req.query.search || '',
    });
    res.status(200).json({ success: true, data: { users } });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateUser(req, res, next) {
  try {
    const user = await createUser(req.user, req.body || {});
    res.status(201).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateUser(req, res, next) {
  try {
    const user = await updateUser(req.user, req.params.id, req.body || {});
    res.status(200).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
}
