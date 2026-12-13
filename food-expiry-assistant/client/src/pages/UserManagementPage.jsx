import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, UserPlus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { storesApi, usersApi } from '../services/apiClient';
import { ROLE_LABELS, ROLES } from '../utils/constants';

export default function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === ROLES.SUPER_ADMIN;

  const [users, setUsers] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [storeFilter, setStoreFilter] = useState('');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newUser, setNewUser] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
    role: ROLES.INVENTORY_STAFF,
    store_id: currentUser?.store_id || '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [usersRes, storesRes] = await Promise.all([
        usersApi.list({
          search,
          role: roleFilter || undefined,
          storeId: storeFilter || undefined,
        }),
        storesApi.list({ includeInactive: false }),
      ]);
      setUsers(usersRes.data.users || []);
      setStores(storesRes.data.stores || []);
    } catch (err) {
      setError(err.message || 'Failed to load user directory.');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, storeFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');

    try {
      const payload = {
        ...newUser,
        role: isSuperAdmin ? newUser.role : ROLES.INVENTORY_STAFF,
        store_id: isSuperAdmin
          ? newUser.role === ROLES.SUPER_ADMIN
            ? null
            : newUser.store_id
          : currentUser.store_id,
      };
      await usersApi.create(payload);
      setNotice(`Account created for ${newUser.email}.`);
      setShowCreateForm(false);
      setNewUser({
        full_name: '',
        email: '',
        password: '',
        phone: '',
        role: ROLES.INVENTORY_STAFF,
        store_id: currentUser?.store_id || '',
      });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to create user.');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(targetUser) {
    setError('');
    setNotice('');
    try {
      await usersApi.update(targetUser.id, { is_active: !targetUser.is_active });
      setNotice(
        `User ${targetUser.full_name} ${targetUser.is_active ? 'deactivated' : 'activated'}.`
      );
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update user status.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {showCreateForm && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Create Staff / Manager Account</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowCreateForm(false)}
            >
              Cancel
            </button>
          </div>
          <div className="panel-body">
            {isSuperAdmin && stores.length === 0 && (
              <div className="alert alert-warning" style={{ marginBottom: '14px' }}>
                No active stores exist yet. Create a store in Store Management before assigning Store Managers or Inventory Staff.
              </div>
            )}
            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="user-name">Full Name</label>
                  <input
                    id="user-name"
                    className="form-input"
                    value={newUser.full_name}
                    onChange={(e) => setNewUser({ ...newUser, full_name: e.target.value })}
                    placeholder="e.g. Priya Sharma"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="user-email">Work Email</label>
                  <input
                    id="user-email"
                    type="email"
                    className="form-input"
                    value={newUser.email}
                    onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                    placeholder="priya@retailchain.com"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="user-password">Temporary Password</label>
                  <input
                    id="user-password"
                    type="password"
                    className="form-input"
                    value={newUser.password}
                    onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                    placeholder="Minimum 8 characters"
                    minLength={8}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="user-phone">Phone (Optional)</label>
                  <input
                    id="user-phone"
                    className="form-input"
                    value={newUser.phone}
                    onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="user-role">Role</label>
                  <select
                    id="user-role"
                    className="form-select"
                    value={isSuperAdmin ? newUser.role : ROLES.INVENTORY_STAFF}
                    disabled={!isSuperAdmin}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  >
                    {isSuperAdmin && <option value={ROLES.SUPER_ADMIN}>Super Admin</option>}
                    {isSuperAdmin && <option value={ROLES.STORE_MANAGER}>Store Manager</option>}
                    <option value={ROLES.INVENTORY_STAFF}>Inventory Staff</option>
                  </select>
                </div>
                {newUser.role !== ROLES.SUPER_ADMIN && (
                  <div className="form-field">
                    <label className="form-label" htmlFor="user-store">Assigned Store</label>
                    <select
                      id="user-store"
                      className="form-select"
                      value={isSuperAdmin ? newUser.store_id : currentUser?.store_id || ''}
                      disabled={!isSuperAdmin}
                      onChange={(e) => setNewUser({ ...newUser, store_id: e.target.value })}
                      required
                    >
                      <option value="">Select store branch...</option>
                      {stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={creating}>
                  {creating ? 'Creating Account...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <h2 className="panel-title">User & Role Directory</h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="search"
              className="form-input"
              style={{ width: '200px' }}
              placeholder="Search name or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="form-select"
              style={{ width: '160px' }}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="">All Roles</option>
              {Object.entries(ROLE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {isSuperAdmin && (
              <select
                className="form-select"
                style={{ width: '190px' }}
                value={storeFilter}
                onChange={(e) => setStoreFilter(e.target.value)}
              >
                <option value="">All Stores</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setShowCreateForm(true);
                setError('');
                setNotice('');
              }}
            >
              <UserPlus size={14} />
              <span>Add User</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Assigned Store</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--color-text-muted)' }}>
                    Loading users...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--color-text-muted)' }}>
                    No users matched your filters.
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const canToggle =
                    u.id !== currentUser?.id &&
                    (isSuperAdmin || u.role === ROLES.INVENTORY_STAFF);
                  return (
                    <tr key={u.id}>
                      <td style={{ fontWeight: 500 }}>
                        {u.full_name}
                        {u.id === currentUser?.id && (
                          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginLeft: '6px' }}>
                            (You)
                          </span>
                        )}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <span className="badge badge-neutral">
                          {ROLE_LABELS[u.role] || u.role}
                        </span>
                      </td>
                      <td>
                        {u.store ? `${u.store.code} — ${u.store.name}` : 'All Branches (HQ)'}
                      </td>
                      <td>
                        <span className={`badge ${u.is_active ? 'badge-success' : 'badge-danger'}`}>
                          {u.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td>
                        {canToggle ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleActive(u)}
                          >
                            {u.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
