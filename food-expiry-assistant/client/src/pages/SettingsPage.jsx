import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { expiryApi, storesApi } from '../services/apiClient';
import {
  EXPIRY_THRESHOLDS_DEFAULT,
  PRODUCT_CATEGORIES,
  ROLES,
} from '../utils/constants';

export default function SettingsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [rules, setRules] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [form, setForm] = useState({
    store_id: isSuperAdmin ? '' : user?.store_id || '',
    category: '',
    critical_max_days: String(EXPIRY_THRESHOLDS_DEFAULT.CRITICAL_MAX_DAYS),
    high_max_days: String(EXPIRY_THRESHOLDS_DEFAULT.HIGH_MAX_DAYS),
    medium_max_days: String(EXPIRY_THRESHOLDS_DEFAULT.MEDIUM_MAX_DAYS),
    low_max_days: String(EXPIRY_THRESHOLDS_DEFAULT.LOW_MAX_DAYS),
  });

  const loadRules = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rulesRes, storesRes] = await Promise.all([
        expiryApi.listRules(),
        isSuperAdmin ? storesApi.list({ includeInactive: false }) : Promise.resolve(null),
      ]);
      setRules(rulesRes.data.rules || []);
      if (storesRes) setStores(storesRes.data.stores || []);
    } catch (err) {
      setError(err.message || 'Failed to load expiry rules.');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  async function handleSaveRule(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      await expiryApi.saveRule({
        store_id: isSuperAdmin ? form.store_id || null : user.store_id,
        category: form.category || null,
        critical_max_days: Number(form.critical_max_days),
        high_max_days: Number(form.high_max_days),
        medium_max_days: Number(form.medium_max_days),
        low_max_days: Number(form.low_max_days),
      });
      setNotice('Expiry threshold rule saved.');
      await loadRules();
    } catch (err) {
      setError(err.message || 'Unable to save expiry rule.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteRule(rule) {
    setError('');
    setNotice('');
    try {
      await expiryApi.deleteRule(rule.id);
      setNotice('Custom expiry rule deleted.');
      await loadRules();
    } catch (err) {
      setError(err.message || 'Unable to delete expiry rule.');
    }
  }

  async function handleRecalculate() {
    setRecalculating(true);
    setError('');
    setNotice('');
    try {
      const res = await expiryApi.recalculate(
        isSuperAdmin ? form.store_id || undefined : user.store_id
      );
      setNotice(
        `Evaluated ${res.data.evaluatedCount} batches and updated ${res.data.updatedCount} batch statuses.`
      );
    } catch (err) {
      setError(err.message || 'Failed to recalculate batch statuses.');
    } finally {
      setRecalculating(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="alert alert-info">
        <strong>Rule Precedence:</strong> Store + Category &gt; Store Default &gt; Global Category &gt; Global Default.
        Expiry priority classifies shelf-life urgency from printed expiry dates and does not predict physical spoilage.
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Configure Expiry Priority Thresholds</h2>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRecalculate}
            disabled={recalculating}
          >
            <RefreshCw size={13} />
            <span>{recalculating ? 'Recalculating...' : 'Sync Batch Statuses'}</span>
          </button>
        </div>
        <div className="panel-body">
          <form onSubmit={handleSaveRule} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Store Scope</label>
                {isSuperAdmin ? (
                  <select
                    className="form-select"
                    value={form.store_id}
                    onChange={(e) => setForm({ ...form, store_id: e.target.value })}
                  >
                    <option value="">Global (All Stores Default)</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="form-input"
                    value={
                      user?.store
                        ? `${user.store.code} — ${user.store.name}`
                        : 'Assigned Store'
                    }
                    disabled
                  />
                )}
              </div>

              <div className="form-field">
                <label className="form-label">Product Category</label>
                <select
                  className="form-select"
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  <option value="">All Categories (Default)</option>
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">Critical Max Days (Default: 0)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.critical_max_days}
                  onChange={(e) =>
                    setForm({ ...form, critical_max_days: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">High Priority Max Days (Default: 3)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.high_max_days}
                  onChange={(e) =>
                    setForm({ ...form, high_max_days: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">Medium Priority Max Days (Default: 7)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.medium_max_days}
                  onChange={(e) =>
                    setForm({ ...form, medium_max_days: e.target.value })
                  }
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label">Low Priority Max Days (Default: 15)</label>
                <input
                  type="number"
                  min="0"
                  className="form-input"
                  value={form.low_max_days}
                  onChange={(e) =>
                    setForm({ ...form, low_max_days: e.target.value })
                  }
                  required
                />
              </div>
            </div>

            <div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={14} />
                <span>{saving ? 'Saving Rule...' : 'Save Threshold Rule'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Active Expiry Rules</h2>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={loadRules}
            disabled={loading}
          >
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Store Scope</th>
                <th>Category</th>
                <th>Critical</th>
                <th>High</th>
                <th>Medium</th>
                <th>Low</th>
                <th>Normal</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ color: 'var(--color-text-muted)' }}>
                    Loading expiry rules...
                  </td>
                </tr>
              ) : rules.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ color: 'var(--color-text-muted)' }}>
                    No custom rules saved in database; built-in defaults (0 / 3 / 7 / 15 days) apply.
                  </td>
                </tr>
              ) : (
                rules.map((r) => {
                  const canDelete = isSuperAdmin || r.store_id === user?.store_id;
                  return (
                    <tr key={r.id}>
                      <td>{r.store ? `${r.store.code} — ${r.store.name}` : 'Global Default'}</td>
                      <td>{r.category || 'All Categories'}</td>
                      <td>&le; {r.critical_max_days}d</td>
                      <td>&le; {r.high_max_days}d</td>
                      <td>&le; {r.medium_max_days}d</td>
                      <td>&le; {r.low_max_days}d</td>
                      <td>&gt; {r.low_max_days}d</td>
                      <td>
                        {canDelete ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteRule(r)}
                          >
                            Delete
                          </button>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                            Global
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
