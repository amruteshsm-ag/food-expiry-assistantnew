import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import StatusCard from '../components/StatusCard';
import { useAuth } from '../hooks/useAuth';
import { alertsApi, analyticsApi, storesApi } from '../services/apiClient';
import { PRIORITY_META, ROLES } from '../utils/constants';

const PRIORITY_COLORS = {
  Expired: '#b91c1c',
  Critical: '#dc2626',
  High: '#b45309',
  Medium: '#d97706',
  Low: '#335c81',
  Normal: '#1f7a5c',
};

export default function SystemOverviewPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [stores, setStores] = useState([]);
  const [storeFilter, setStoreFilter] = useState('');
  const [analytics, setAnalytics] = useState(null);
  const [openAlerts, setOpenAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [analyticsRes, alertRes, storeRes] = await Promise.all([
        analyticsApi.getDashboard(storeFilter || undefined),
        alertsApi.list({
          storeId: storeFilter || undefined,
          status: 'open',
          limit: 6,
        }),
        isSuperAdmin ? storesApi.list({ includeInactive: false }) : Promise.resolve(null),
      ]);
      setAnalytics(analyticsRes.data);
      setOpenAlerts(alertRes.data?.alerts || []);
      if (storeRes) setStores(storeRes.data.stores || []);
    } catch (err) {
      setError(err.message || 'Unable to load retail analytics.');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, isSuperAdmin]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const kpis = analytics?.kpis || {};
  const charts = analytics?.charts || {};
  const activeDistribution = (charts.expiryDistribution || []).filter((d) => d.batches > 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {error && <div className="alert alert-danger">{error}</div>}

      {/* Top Toolbar */}
      <div
        className="panel"
        style={{
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ fontWeight: 600, fontSize: '14px' }}>
            Retail Inventory &amp; Expiry Intelligence Overview
          </div>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
            Live metrics calculated directly from active batches, expiry rules, and wastage records.
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {isSuperAdmin && (
            <select
              className="form-select"
              style={{ width: '200px' }}
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value)}
            >
              <option value="">All Branches</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </select>
          )}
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
      </div>

      {/* 8 KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '14px',
        }}
      >
        <StatusCard
          label="Total Products"
          value={kpis.totalProducts ?? 0}
          helper="Active SKUs in store catalog"
          badgeText="Catalog"
          badgeTone="neutral"
        />
        <StatusCard
          label="Sellable Inventory Qty"
          value={`${kpis.totalInventoryUnits ?? 0} units`}
          helper={`${kpis.totalActiveBatches ?? 0} active sellable batches`}
          badgeText="Sellable"
          badgeTone="success"
        />
        <StatusCard
          label="Expiring Within 7 Days"
          value={`${kpis.expiringWithin7DaysBatches ?? 0} batches`}
          helper={`${kpis.expiringWithin7DaysUnits ?? 0} units requiring FEFO rotation`}
          badgeText="7d Window"
          badgeTone={(kpis.expiringWithin7DaysBatches ?? 0) > 0 ? 'warning' : 'success'}
        />
        <StatusCard
          label="Expired Stock (Unsellable)"
          value={`${kpis.expiredBatchesCount ?? 0} batches`}
          helper={`${kpis.expiredUnits ?? 0} units pending disposal`}
          badgeText={(kpis.expiredBatchesCount ?? 0) > 0 ? 'Remove' : 'Zero'}
          badgeTone={(kpis.expiredBatchesCount ?? 0) > 0 ? 'danger' : 'success'}
        />
        <StatusCard
          label="Critical Inventory"
          value={`${kpis.criticalBatchesCount ?? 0} batches`}
          helper={`${kpis.criticalUnits ?? 0} units expired or expiring today`}
          badgeText="Immediate"
          badgeTone={(kpis.criticalBatchesCount ?? 0) > 0 ? 'danger' : 'neutral'}
        />
        <StatusCard
          label="Value at Risk (<= 7 Days)"
          value={`₹${Number(kpis.nearExpiryValue ?? 0).toFixed(2)}`}
          helper="Estimated retail value of near-expiry stock"
          badgeText="At Risk"
          badgeTone="warning"
        />
        <StatusCard
          label="Recorded Wastage"
          value={`₹${Number(kpis.recordedWastageLoss ?? 0).toFixed(2)}`}
          helper={`${kpis.recordedWastageUnits ?? 0} units written off`}
          badgeText="Loss"
          badgeTone="neutral"
        />
      </div>

      {/* Charts Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
          gap: '16px',
        }}
      >
        {/* Category-wise Inventory */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Category-Wise Inventory (Units)</h2>
          </div>
          <div className="panel-body" style={{ height: '270px' }}>
            {(charts.categoryInventory || []).length === 0 ? (
              <div style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
                No batch inventory available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.categoryInventory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="sellableUnits" name="Sellable" fill="#0f2744" />
                  <Bar dataKey="nearExpiryUnits" name="Near Expiry (<=7d)" fill="#b45309" />
                  <Bar dataKey="expiredUnits" name="Expired" fill="#b91c1c" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Expiry Status Distribution */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Expiry Status Distribution (Batches)</h2>
          </div>
          <div className="panel-body" style={{ height: '270px' }}>
            {activeDistribution.length === 0 ? (
              <div style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
                No active or expired batches to classify yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activeDistribution}
                    dataKey="batches"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={88}
                    label
                  >
                    {activeDistribution.map((entry) => (
                      <Cell
                        key={entry.label}
                        fill={PRIORITY_COLORS[entry.label] || '#335c81'}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Expiry Horizon Trends */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Upcoming Expiry Window Trends (Units)</h2>
          </div>
          <div className="panel-body" style={{ height: '270px' }}>
            {(charts.expiryTrends || []).every((d) => d.units === 0) ? (
              <div style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
                No inventory scheduled across expiry windows yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.expiryTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="units" name="Units" fill="#1e3a5f" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Store-wise Comparison */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Store-Wise Inventory Comparison</h2>
          </div>
          <div className="panel-body" style={{ height: '270px' }}>
            {(charts.storeComparison || []).length === 0 ? (
              <div style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
                No store batch metrics available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.storeComparison}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="storeCode" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="sellableUnits" name="Sellable Units" fill="#1f7a5c" />
                  <Bar dataKey="nearExpiryUnits" name="Near Expiry" fill="#b45309" />
                  <Bar dataKey="expiredUnits" name="Expired" fill="#b91c1c" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Recorded Wastage Trends */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Recorded Wastage Trends (INR Loss &amp; Units)</h2>
        </div>
        <div className="panel-body" style={{ height: '240px' }}>
          {(charts.wastageTrends || []).length === 0 ? (
            <div style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
              No wastage records logged yet. Wastage entries appear when staff record wastage or disposal in Batch Management.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.wastageTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="estimatedLoss"
                  name="Estimated Loss (INR)"
                  stroke="#b91c1c"
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="unitsWasted"
                  name="Units Wasted"
                  stroke="#0f2744"
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Open Expiry Alerts Table */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Open Expiry Alerts</h2>
          <Link to="/alerts" className="btn btn-primary btn-sm">
            Manage All Alerts
          </Link>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Priority</th>
                <th>Product</th>
                <th>Batch</th>
                <th>Store</th>
                <th>Qty</th>
                <th>Expiry Date</th>
                <th>Recommended Action</th>
              </tr>
            </thead>
            <tbody>
              {openAlerts.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--color-text-muted)' }}>
                    No open expiry alerts right now. Visit Expiry Alerts to scan batches.
                  </td>
                </tr>
              ) : (
                openAlerts.map((a) => {
                  const pMeta = PRIORITY_META[a.priority] || PRIORITY_META.low;
                  return (
                    <tr key={a.id}>
                      <td>
                        <span className={`badge badge-${pMeta.tone}`}>{pMeta.label}</span>
                      </td>
                      <td style={{ fontWeight: 500 }}>{a.product?.name || '—'}</td>
                      <td>{a.batch?.batch_number || '—'}</td>
                      <td>{a.store?.code || '—'}</td>
                      <td>
                        {a.batch?.available_quantity ?? 0} {a.product?.unit || 'pcs'}
                      </td>
                      <td>{a.batch?.expiry_date || '—'}</td>
                      <td style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                        {a.recommended_action}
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
