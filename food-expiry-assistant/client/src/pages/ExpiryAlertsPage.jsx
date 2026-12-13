import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, RefreshCw } from 'lucide-react';
import StatusCard from '../components/StatusCard';
import { useAuth } from '../hooks/useAuth';
import { alertsApi, storesApi } from '../services/apiClient';
import {
  ALERT_STATUS_META,
  ALERT_TYPE_LABELS,
  PRIORITY_META,
  ROLES,
} from '../utils/constants';

export default function ExpiryAlertsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [alerts, setAlerts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [stores, setStores] = useState([]);

  const [storeFilter, setStoreFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('open');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [alertRes, storeRes] = await Promise.all([
        alertsApi.list({
          storeId: storeFilter || undefined,
          status: statusFilter,
          priority: priorityFilter || undefined,
          alertType: typeFilter || undefined,
          page,
          limit: 15,
        }),
        isSuperAdmin ? storesApi.list({ includeInactive: false }) : Promise.resolve(null),
      ]);
      setAlerts(alertRes.data.alerts || []);
      setSummary(alertRes.data.summary || null);
      setPagination(alertRes.data.pagination || { page: 1, total: 0, totalPages: 1 });
      if (storeRes) setStores(storeRes.data.stores || []);
    } catch (err) {
      setError(err.message || 'Failed to load expiry alerts.');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, statusFilter, priorityFilter, typeFilter, page, isSuperAdmin]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  async function handleSyncAlerts() {
    setSyncing(true);
    setError('');
    setNotice('');
    try {
      const res = await alertsApi.sync(storeFilter || undefined);
      const d = res.data;
      setNotice(
        `Evaluated ${d.evaluatedBatches} batches: ${d.createdCount} new alerts created, ${d.resolvedCount} cleared, ${d.skippedDuplicates} duplicates skipped.`
      );
      await loadAlerts();
    } catch (err) {
      setError(err.message || 'Failed to sync expiry alerts.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleUpdateStatus(alertId, nextStatus) {
    setError('');
    setNotice('');
    try {
      await alertsApi.updateStatus(alertId, nextStatus);
      setNotice(`Alert marked as ${nextStatus}.`);
      await loadAlerts();
    } catch (err) {
      setError(err.message || 'Unable to update alert status.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
        }}
      >
        <StatusCard
          label="Open Alerts"
          value={summary?.open ?? 0}
          helper="Unacknowledged operational items"
          badgeText={(summary?.open ?? 0) > 0 ? 'Action' : 'Clear'}
          badgeTone={(summary?.open ?? 0) > 0 ? 'danger' : 'success'}
        />
        <StatusCard
          label="Critical Alerts"
          value={summary?.critical ?? 0}
          helper="Expired or expiring today"
          badgeText="Immediate"
          badgeTone="danger"
        />
        <StatusCard
          label="High Priority"
          value={summary?.high ?? 0}
          helper="Expiring within threshold (1–3d)"
          badgeText="High"
          badgeTone="warning"
        />
        <StatusCard
          label="Acknowledged"
          value={summary?.acknowledged ?? 0}
          helper="Being handled by store staff"
          badgeText="In Progress"
          badgeTone="neutral"
        />
      </div>

      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 className="panel-title">Automated Expiry Alerts</h2>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              Deduplicated alerts generated from batch expiry thresholds, OCR verification state, and stock changes.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <select
              className="form-select"
              style={{ width: '145px' }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="open">Open</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
              <option value="all">All Statuses</option>
            </select>

            <select
              className="form-select"
              style={{ width: '145px' }}
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              className="form-select"
              style={{ width: '170px' }}
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Alert Types</option>
              {Object.entries(ALERT_TYPE_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </select>

            {isSuperAdmin && (
              <select
                className="form-select"
                style={{ width: '175px' }}
                value={storeFilter}
                onChange={(e) => {
                  setStoreFilter(e.target.value);
                  setPage(1);
                }}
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
              onClick={handleSyncAlerts}
              disabled={syncing}
            >
              <BellRing size={14} />
              <span>{syncing ? 'Scanning...' : 'Scan & Sync Alerts'}</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={loadAlerts}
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
                <th>Priority</th>
                <th>Product &amp; Batch</th>
                <th>Store</th>
                <th>Qty</th>
                <th>Expiry Date</th>
                <th>Type</th>
                <th>Recommended Staff Action</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ color: 'var(--color-text-muted)' }}>
                    Loading expiry alerts...
                  </td>
                </tr>
              ) : alerts.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ color: 'var(--color-text-muted)' }}>
                    No alerts match this filter. Click &quot;Scan &amp; Sync Alerts&quot; to evaluate active inventory.
                  </td>
                </tr>
              ) : (
                alerts.map((a) => {
                  const pMeta = PRIORITY_META[a.priority] || PRIORITY_META.low;
                  const sMeta = ALERT_STATUS_META[a.status] || ALERT_STATUS_META.open;
                  return (
                    <tr key={a.id}>
                      <td>
                        <span className={`badge badge-${pMeta.tone}`}>{pMeta.label}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{a.product?.name || '—'}</div>
                        <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                          Batch: {a.batch?.batch_number || '—'} · {a.product?.sku}
                        </div>
                      </td>
                      <td>{a.store ? `${a.store.code}` : '—'}</td>
                      <td>
                        {a.batch?.available_quantity ?? 0} {a.product?.unit || 'pcs'}
                      </td>
                      <td>{a.batch?.expiry_date || '—'}</td>
                      <td>{ALERT_TYPE_LABELS[a.alert_type] || a.alert_type}</td>
                      <td style={{ maxWidth: '250px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                        {a.recommended_action}
                      </td>
                      <td>
                        <span className={`badge badge-${sMeta.tone}`}>{sMeta.label}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {a.status === 'open' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleUpdateStatus(a.id, 'acknowledged')}
                            >
                              Acknowledge
                            </button>
                          )}
                          {(a.status === 'open' || a.status === 'acknowledged') && (
                            <>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleUpdateStatus(a.id, 'resolved')}
                              >
                                Resolve
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleUpdateStatus(a.id, 'dismissed')}
                              >
                                Dismiss
                              </button>
                            </>
                          )}
                          <Link
                            to={`/batches?productId=${a.product_id}`}
                            className="btn btn-secondary btn-sm"
                          >
                            Batch
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 18px',
            borderTop: '1px solid var(--color-border)',
            fontSize: '12px',
            color: 'var(--color-text-secondary)',
          }}
        >
          <span>
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} alerts)
          </span>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => setPage((prev) => prev + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
