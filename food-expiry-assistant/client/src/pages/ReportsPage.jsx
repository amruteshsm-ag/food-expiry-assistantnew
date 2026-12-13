import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { analyticsApi, storesApi } from '../services/apiClient';
import { ROLES } from '../utils/constants';

const REPORT_TYPES = [
  { id: 'near_expiry', label: 'Near-Expiry Stock (<= 15d)' },
  { id: 'expired', label: 'Expired Stock (Unsellable)' },
  { id: 'category', label: 'Category-Wise Inventory' },
  { id: 'store', label: 'Store-Wise Comparison' },
  { id: 'wastage', label: 'Recorded Wastage' },
];

export default function ReportsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [reportType, setReportType] = useState('near_expiry');
  const [stores, setStores] = useState([]);
  const [storeFilter, setStoreFilter] = useState('');
  const [report, setReport] = useState({ columns: [], rows: [] });

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isSuperAdmin) return;
    storesApi
      .list({ includeInactive: false })
      .then((res) => setStores(res.data.stores || []))
      .catch(() => {});
  }, [isSuperAdmin]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await analyticsApi.getReport(reportType, storeFilter || undefined);
      setReport(res.data || { columns: [], rows: [] });
    } catch (err) {
      setError(err.message || 'Failed to load report.');
    } finally {
      setLoading(false);
    }
  }, [reportType, storeFilter]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  async function handleExportCsv() {
    setExporting(true);
    setError('');
    try {
      await analyticsApi.downloadCsv(reportType, storeFilter || undefined);
    } catch (err) {
      setError(err.message || 'Failed to export CSV.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {REPORT_TYPES.map((rt) => (
              <button
                key={rt.id}
                type="button"
                className={`btn btn-sm ${
                  reportType === rt.id ? 'btn-primary' : 'btn-secondary'
                }`}
                onClick={() => setReportType(rt.id)}
              >
                {rt.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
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
              onClick={handleExportCsv}
              disabled={exporting || loading}
            >
              <Download size={14} />
              <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={loadReport}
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
                {report.columns.map((col) => (
                  <th key={col.key}>{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={Math.max(1, report.columns.length)} style={{ color: 'var(--color-text-muted)' }}>
                    Generating report...
                  </td>
                </tr>
              ) : report.rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, report.columns.length)} style={{ color: 'var(--color-text-muted)' }}>
                    No records matched this report.
                  </td>
                </tr>
              ) : (
                report.rows.map((row, rowIdx) => (
                  <tr key={rowIdx}>
                    {report.columns.map((col) => (
                      <td key={col.key}>
                        {row[col.key] !== null && row[col.key] !== undefined
                          ? String(row[col.key])
                          : '—'}
                      </td>
                    ))}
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
