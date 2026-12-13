import React, { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { storesApi } from '../services/apiClient';
import { ROLES, STORE_TYPE_LABELS } from '../utils/constants';

const EMPTY_FORM = {
  code: '',
  name: '',
  store_type: 'supermarket',
  city: '',
  state: '',
  address: '',
};

export default function StoreManagementPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(true);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const fetchStores = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await storesApi.list({ includeInactive, search });
      setStores(res.data.stores || []);
    } catch (err) {
      setError(err.message || 'Failed to load stores.');
    } finally {
      setLoading(false);
    }
  }, [includeInactive, search]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  function openCreateForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError('');
    setNotice('');
  }

  function openEditForm(store) {
    setEditingId(store.id);
    setForm({
      code: store.code,
      name: store.name,
      store_type: store.store_type,
      city: store.city,
      state: store.state,
      address: store.address || '',
    });
    setShowForm(true);
    setError('');
    setNotice('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      if (editingId) {
        await storesApi.update(editingId, form);
        setNotice('Store branch updated successfully.');
      } else {
        await storesApi.create(form);
        setNotice('Store branch created successfully.');
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await fetchStores();
    } catch (err) {
      setError(err.message || 'Failed to save store.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(store) {
    setError('');
    setNotice('');
    try {
      await storesApi.update(store.id, { is_active: !store.is_active });
      setNotice(
        `Store ${store.name} ${store.is_active ? 'deactivated' : 'activated'}.`
      );
      await fetchStores();
    } catch (err) {
      setError(err.message || 'Unable to update store status.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {isSuperAdmin && showForm && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              {editingId ? 'Edit Store Branch' : 'Register New Store Branch'}
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
          </div>
          <div className="panel-body">
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="store-code">Store Code</label>
                  <input
                    id="store-code"
                    className="form-input"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="e.g. SB-BLR-01"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="store-name">Branch Name</label>
                  <input
                    id="store-name"
                    className="form-input"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Smart Bazaar Indiranagar"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="store-type">Store Type</label>
                  <select
                    id="store-type"
                    className="form-select"
                    value={form.store_type}
                    onChange={(e) => setForm({ ...form, store_type: e.target.value })}
                  >
                    {Object.entries(STORE_TYPE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="store-city">City</label>
                  <input
                    id="store-city"
                    className="form-input"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="e.g. Bengaluru"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="store-state">State</label>
                  <input
                    id="store-state"
                    className="form-input"
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    placeholder="e.g. Karnataka"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="store-address">Address</label>
                  <input
                    id="store-address"
                    className="form-input"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Street / Sector"
                  />
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Store'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <h2 className="panel-title">
            {isSuperAdmin ? 'Retail Branches & Warehouses' : 'Assigned Store Branch'}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {isSuperAdmin && (
              <>
                <input
                  type="search"
                  className="form-input"
                  style={{ width: '220px' }}
                  placeholder="Search code, name, or city..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={includeInactive}
                    onChange={(e) => setIncludeInactive(e.target.checked)}
                  />
                  Show inactive
                </label>
                <button type="button" className="btn btn-primary" onClick={openCreateForm}>
                  <Plus size={14} />
                  <span>Add Store</span>
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={fetchStores}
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
                <th>Code</th>
                <th>Branch Name</th>
                <th>Type</th>
                <th>Location</th>
                <th>Status</th>
                {isSuperAdmin && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isSuperAdmin ? 6 : 5} style={{ color: 'var(--color-text-muted)' }}>
                    Loading stores...
                  </td>
                </tr>
              ) : stores.length === 0 ? (
                <tr>
                  <td colSpan={isSuperAdmin ? 6 : 5} style={{ color: 'var(--color-text-muted)' }}>
                    No store branches found.
                  </td>
                </tr>
              ) : (
                stores.map((store) => (
                  <tr key={store.id}>
                    <td style={{ fontWeight: 600 }}>{store.code}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{store.name}</div>
                      {store.address && (
                        <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                          {store.address}
                        </div>
                      )}
                    </td>
                    <td>{STORE_TYPE_LABELS[store.store_type] || store.store_type}</td>
                    <td>
                      {store.city}, {store.state}
                    </td>
                    <td>
                      <span className={`badge ${store.is_active ? 'badge-success' : 'badge-danger'}`}>
                        {store.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditForm(store)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleToggleActive(store)}
                          >
                            {store.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
