import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw, ScanLine } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import StatusCard from '../components/StatusCard';
import { dashboardApi } from '../services/apiClient';

const CHART_COLORS = {
  Expired: '#b91c1c',
  'Urgent (1–3d)': '#b45309',
  'Warning (4–7d)': '#d97706',
  'Safe (>7d)': '#1f7a5c',
};

const PRIORITY_BADGE = {
  Expired: 'badge-danger',
  Urgent: 'badge-warning',
  Warning: 'badge-warning',
  Safe: 'badge-success',
};

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await dashboardApi.getSummary();
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const counts = data?.counts || {};
  const chartData = data?.chartData || [];
  const immediateAttention = data?.immediateAttention || [];
  const recentEntries = data?.recentEntries || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}

      {/* Quick Actions Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <Link to="/scanner" className="btn btn-primary">
            <ScanLine size={15} />
            <span>Scan Product Label</span>
          </Link>
          <Link to="/inventory" className="btn btn-secondary">
            <Plus size={15} />
            <span>Quick Add Product</span>
          </Link>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={loadDashboard}
          disabled={loading}
        >
          <RefreshCw size={13} />
          <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* 4 Essential Metric Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '14px',
        }}
      >
        <StatusCard
          label="Total Products"
          value={counts.totalProducts ?? 0}
          helper="Items tracked in store"
          badgeText="Catalog"
          badgeTone="neutral"
        />
        <StatusCard
          label="Expiring Soon"
          value={counts.expiringSoon ?? 0}
          helper="Batches within 7 days"
          badgeText="Monitor"
          badgeTone={(counts.expiringSoon ?? 0) > 0 ? 'warning' : 'success'}
        />
        <StatusCard
          label="Already Expired"
          value={counts.expired ?? 0}
          helper="Remove from shelf immediately"
          badgeText={(counts.expired ?? 0) > 0 ? 'Remove' : 'None'}
          badgeTone={(counts.expired ?? 0) > 0 ? 'danger' : 'success'}
        />
        <StatusCard
          label="Immediate Attention"
          value={counts.immediateAttention ?? 0}
          helper="Expired or expiring in 0–3 days"
          badgeText={(counts.immediateAttention ?? 0) > 0 ? 'Urgent' : 'Clear'}
          badgeTone={(counts.immediateAttention ?? 0) > 0 ? 'danger' : 'success'}
        />
      </div>

      {/* Simple Expiry Overview Chart + Immediate Attention */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '16px',
        }}
      >
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Expiry Overview (Batches)</h2>
          </div>
          <div className="panel-body" style={{ height: '250px' }}>
            {chartData.every((d) => d.batches === 0) ? (
              <div style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
                No active batches yet. Add or scan a product to see expiry status.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11.5 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11.5 }} />
                  <Tooltip />
                  <Bar dataKey="batches" name="Batches">
                    {chartData.map((entry) => (
                      <Cell
                        key={entry.category}
                        fill={CHART_COLORS[entry.category] || '#0f2744'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Immediate Attention (FEFO)</h2>
            <Link to="/alerts" className="btn btn-secondary btn-sm">
              View All Alerts
            </Link>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Expiry Date</th>
                  <th>Priority</th>
                </tr>
              </thead>
              <tbody>
                {immediateAttention.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--color-text-muted)' }}>
                      No urgent or expired batches right now.
                    </td>
                  </tr>
                ) : (
                  immediateAttention.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 500 }}>
                        {item.product?.product_name || '—'}
                      </td>
                      <td>
                        {item.quantity} {item.quantity_unit || 'pcs'}
                      </td>
                      <td>
                        {item.expiry_date} (
                        {item.remaining_days < 0
                          ? `${Math.abs(item.remaining_days)}d ago`
                          : item.remaining_days === 0
                            ? 'Today'
                            : `${item.remaining_days}d`}
                        )
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            PRIORITY_BADGE[item.priority] || 'badge-neutral'
                          }`}
                        >
                          {item.priority}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Inventory Entries */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Recent Inventory Entries</h2>
          <Link to="/inventory" className="btn btn-secondary btn-sm">
            Open Inventory
          </Link>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Batch #</th>
                <th>Quantity</th>
                <th>Expiry Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--color-text-muted)' }}>
                    No inventory batches recorded yet.
                  </td>
                </tr>
              ) : (
                recentEntries.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontWeight: 500 }}>
                      {item.product?.product_name || '—'}
                    </td>
                    <td>{item.product?.category || '—'}</td>
                    <td>{item.batch_number}</td>
                    <td>
                      {item.quantity} {item.quantity_unit || 'pcs'}
                    </td>
                    <td>{item.expiry_date}</td>
                    <td>
                      <span
                        className={`badge ${
                          PRIORITY_BADGE[item.priority] || 'badge-neutral'
                        }`}
                      >
                        {item.priority}
                      </span>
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
