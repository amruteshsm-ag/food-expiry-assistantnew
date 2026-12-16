import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, SlidersHorizontal } from 'lucide-react';
import StatusCard from '../components/StatusCard';
import { alertsApi } from '../services/apiClient';

const PRIORITY_BADGE = {
  Expired: 'badge-danger',
  Urgent: 'badge-warning',
  Warning: 'badge-warning',
  Safe: 'badge-success',
};

function formatRemaining(days) {
  if (days < 0) return `Expired ${Math.abs(days)}d ago`;
  if (days === 0) return 'Today';
  return `${days} days`;
}

export default function ExpiryAlertsPage() {
  const [filterMode, setFilterMode] = useState('attention'); // 'attention' | 'Expired' | 'Urgent' | 'Warning' | 'Safe' | 'handled'
  const [urgentDays, setUrgentDays] = useState(3);
  const [warningDays, setWarningDays] = useState(7);
  const [showThresholds, setShowThresholds] = useState(false);

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ expired: 0, urgent: 0, warning: 0, safe: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { urgentDays, warningDays };
      if (filterMode === 'handled') {
        params.includeHandled = true;
      } else if (filterMode === 'Safe') {
        params.priority = 'Safe';
      } else if (['Expired', 'Urgent', 'Warning'].includes(filterMode)) {
        params.priority = filterMode;
      }

      const res = await alertsApi.list(params);
      setItems(res.data.items || []);
      setSummary(res.data.summary || { expired: 0, urgent: 0, warning: 0, safe: 0 });
    } catch (err) {
      setError(err.message || 'Failed to load expiry alerts.');
    } finally {
      setLoading(false);
    }
  }, [filterMode, urgentDays, warningDays]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  async function handleAction(item, action) {
    setError('');
    setNotice('');
    try {
      await alertsApi.performAction(item.id, action);
      setNotice(
        `${item.product?.product_name || 'Batch'} (${item.batch_number}) marked as ${action}.`
      );
      await loadAlerts();
    } catch (err) {
      setError(err.message || 'Failed to update batch.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {/* 4 Priority Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '14px',
        }}
      >
        <StatusCard
          label="Expired"
          value={summary.expired ?? 0}
          helper="Do not sell — remove now"
          badgeText={(summary.expired ?? 0) > 0 ? 'Remove' : 'None'}
          badgeTone={(summary.expired ?? 0) > 0 ? 'danger' : 'success'}
        />
        <StatusCard
          label={`Urgent (0–${urgentDays}d)`}
          value={summary.urgent ?? 0}
          helper="Handle immediately via FEFO"
          badgeText="Urgent"
          badgeTone={(summary.urgent ?? 0) > 0 ? 'warning' : 'neutral'}
        />
        <StatusCard
          label={`Warning (${urgentDays + 1}–${warningDays}d)`}
          value={summary.warning ?? 0}
          helper="Monitor daily sell-through"
          badgeText="Warning"
          badgeTone="warning"
        />
        <StatusCard
          label={`Safe (>${warningDays}d)`}
          value={summary.safe ?? 0}
          helper="Normal shelf life"
          badgeText="Safe"
          badgeTone="success"
        />
      </div>

      {/* Alerts List */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {[
              { id: 'attention', label: 'Needs Attention' },
              { id: 'Expired', label: 'Expired' },
              { id: 'Urgent', label: 'Urgent' },
              { id: 'Warning', label: 'Warning' },
              { id: 'Safe', label: 'Safe' },
              { id: 'handled', label: 'Removed / Wasted' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`btn btn-sm ${
                  filterMode === tab.id ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => setFilterMode(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowThresholds((prev) => !prev)}
            >
              <SlidersHorizontal size={13} />
              <span>Thresholds</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={loadAlerts}
              disabled={loading}
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {showThresholds && (
          <div
            style={{
              padding: '12px 18px',
              backgroundColor: 'var(--color-bg-subtle)',
              borderBottom: '1px solid var(--color-border)',
              display: 'flex',
              gap: '14px',
              alignItems: 'center',
              flexWrap: 'wrap',
              fontSize: '12.5px',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Urgent max days:</span>
              <input
                type="number"
                min="1"
                max="30"
                className="form-input"
                style={{ width: '72px' }}
                value={urgentDays}
                onChange={(e) => setUrgentDays(Math.max(1, Number(e.target.value) || 1))}
              />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>Warning max days:</span>
              <input
                type="number"
                min="1"
                max="60"
                className="form-input"
                style={{ width: '72px' }}
                value={warningDays}
                onChange={(e) => setWarningDays(Math.max(1, Number(e.target.value) || 1))}
              />
            </label>
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Quantity</th>
                <th>Expiry Date</th>
                <th>Remaining</th>
                <th>Priority &amp; FEFO</th>
                <th>Guidance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--color-text-muted)' }}>
                    Checking batch expiry dates...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--color-text-muted)' }}>
                    No batches in this category.
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {item.product?.product_name || '—'}
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--color-text-muted)' }}>
                        {item.batch_number} · {item.product?.category}
                        {item.status === 'reviewed' ? ' · Reviewed' : ''}
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {item.quantity} {item.quantity_unit || 'pcs'}
                    </td>
                    <td>{item.expiry_date}</td>
                    <td>{formatRemaining(item.remaining_days)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <span
                          className={`badge ${
                            PRIORITY_BADGE[item.priority] || 'badge-neutral'
                          }`}
                        >
                          {item.priority}
                        </span>
                        {item.is_rotate_first && (
                          <span className="badge badge-neutral">FEFO #1</span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: '12px', color: 'var(--color-text-secondary)', maxWidth: '240px' }}>
                      {item.recommended_action}
                    </td>
                    <td>
                      {filterMode === 'handled' ? (
                        <span className="badge badge-neutral">{item.status}</span>
                      ) : (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {item.status !== 'reviewed' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleAction(item, 'reviewed')}
                            >
                              Reviewed
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleAction(item, 'removed')}
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleAction(item, 'wasted')}
                          >
                            Wasted
                          </button>
                        </div>
                      )}
                    </td>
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
