import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import StatusCard from '../components/StatusCard';
import { useAuth } from '../hooks/useAuth';
import { batchesApi, expiryApi, productsApi, storesApi } from '../services/apiClient';
import {
  BATCH_STATUS_META,
  MOVEMENT_TYPE_LABELS,
  PRIORITY_META,
  ROLES,
  WASTAGE_REASON_LABELS,
} from '../utils/constants';

export default function BatchManagementPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewTab, setViewTab] = useState('fefo'); // 'fefo' | 'expired' | 'all'
  const [batches, setBatches] = useState([]);
  const [fefoQueue, setFefoQueue] = useState([]);
  const [expiredBatches, setExpiredBatches] = useState([]);
  const [fefoSummary, setFefoSummary] = useState(null);

  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });

  const [storeFilter, setStoreFilter] = useState('');
  const [productFilter, setProductFilter] = useState(searchParams.get('productId') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showAddForm, setShowAddForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newBatch, setNewBatch] = useState({
    product_id: searchParams.get('productId') || '',
    batch_number: '',
    manufacturing_date: '',
    expiry_date: '',
    initial_quantity: '',
    date_received: new Date().toISOString().slice(0, 10),
  });

  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({
    movement_type: 'sold',
    quantity: '',
    reason: '',
    wastage_reason: 'expired',
  });
  const [adjusting, setAdjusting] = useState(false);

  const [historyTarget, setHistoryTarget] = useState(null);
  const [movements, setMovements] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [batchRes, fefoRes, prodRes, storeRes] = await Promise.all([
        batchesApi.list({
          storeId: storeFilter || undefined,
          productId: productFilter || undefined,
          status: statusFilter || undefined,
          search,
          page,
          limit: 15,
        }),
        expiryApi.getFefoQueue({
          storeId: storeFilter || undefined,
          priority: priorityFilter || undefined,
        }),
        productsApi.list({
          storeId: storeFilter || undefined,
          limit: 100,
        }),
        isSuperAdmin ? storesApi.list({ includeInactive: false }) : Promise.resolve(null),
      ]);
      setBatches(batchRes.data.batches || []);
      setPagination(batchRes.data.pagination || { page: 1, total: 0, totalPages: 1 });
      setFefoQueue(fefoRes.data.fefoQueue || []);
      setExpiredBatches(fefoRes.data.expiredBatches || []);
      setFefoSummary(fefoRes.data.summary || null);
      setProducts(prodRes.data.products || []);
      if (storeRes) setStores(storeRes.data.stores || []);
    } catch (err) {
      setError(err.message || 'Failed to load batch and FEFO data.');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, productFilter, statusFilter, priorityFilter, search, page, isSuperAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateBatch(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    setNotice('');

    try {
      await batchesApi.create({
        ...newBatch,
        manufacturing_date: newBatch.manufacturing_date || null,
        initial_quantity: Number(newBatch.initial_quantity),
      });
      setNotice(`Batch "${newBatch.batch_number.toUpperCase()}" added.`);
      setShowAddForm(false);
      setNewBatch({
        product_id: productFilter || '',
        batch_number: '',
        manufacturing_date: '',
        expiry_date: '',
        initial_quantity: '',
        date_received: new Date().toISOString().slice(0, 10),
      });
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to create batch.');
    } finally {
      setCreating(false);
    }
  }

  function openAdjustPanel(batch, defaultMovement) {
    const isExpired = batch.is_expired || batch.status === 'expired' || batch.days_remaining < 0;
    setAdjustTarget(batch);
    setAdjustForm({
      movement_type: defaultMovement || (isExpired ? 'disposed' : 'sold'),
      quantity: isExpired ? String(batch.available_quantity) : '',
      reason: isExpired ? 'Expired batch removed from sales floor' : '',
      wastage_reason: isExpired ? 'expired' : 'damaged',
    });
    setHistoryTarget(null);
    setError('');
    setNotice('');
  }

  async function handleAdjustSubmit(e) {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjusting(true);
    setError('');
    setNotice('');

    try {
      await batchesApi.adjustStock(adjustTarget.id, {
        movement_type: adjustForm.movement_type,
        quantity: Number(adjustForm.quantity),
        reason: adjustForm.reason,
        wastage_reason: adjustForm.wastage_reason,
      });
      setNotice(`Updated stock for batch "${adjustTarget.batch_number}".`);
      setAdjustTarget(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to adjust batch stock.');
    } finally {
      setAdjusting(false);
    }
  }

  async function openHistory(batch) {
    setHistoryTarget(batch);
    setAdjustTarget(null);
    setLoadingHistory(true);
    setMovements([]);
    try {
      const res = await batchesApi.getMovements(batch.id);
      setMovements(res.data.movements || []);
    } catch (err) {
      setError(err.message || 'Failed to load movement history.');
    } finally {
      setLoadingHistory(false);
    }
  }

  function renderDaysBadge(days) {
    if (days < 0) {
      return <span className="badge badge-danger">Expired ({Math.abs(days)}d ago)</span>;
    }
    if (days === 0) {
      return <span className="badge badge-danger">Expires Today</span>;
    }
    if (days <= 3) {
      return <span className="badge badge-danger">{days}d left</span>;
    }
    if (days <= 7) {
      return <span className="badge badge-warning">{days}d left</span>;
    }
    return <span className="badge badge-success">{days}d left</span>;
  }

  const displayedFefo = productFilter
    ? fefoQueue.filter((b) => b.product_id === productFilter)
    : fefoQueue;

  const displayedExpired = productFilter
    ? expiredBatches.filter((b) => b.product_id === productFilter)
    : expiredBatches;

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
          label="Expired Stock (Unsellable)"
          value={`${fefoSummary?.expired_units ?? 0} units`}
          helper={`${fefoSummary?.expired_batches_count ?? 0} batches · ₹${(fefoSummary?.expired_value ?? 0).toFixed(2)}`}
          badgeText={(fefoSummary?.expired_units ?? 0) > 0 ? 'Remove' : 'Clear'}
          badgeTone={(fefoSummary?.expired_units ?? 0) > 0 ? 'danger' : 'success'}
        />
        <StatusCard
          label="Critical & High (0–3d)"
          value={`${(fefoSummary?.by_priority?.critical ?? 0) + (fefoSummary?.by_priority?.high ?? 0)} batches`}
          helper="Immediate FEFO front-shelf rotation"
          badgeText="Priority"
          badgeTone="danger"
        />
        <StatusCard
          label="Medium Priority (4–7d)"
          value={`${fefoSummary?.by_priority?.medium ?? 0} batches`}
          helper="Monitor daily sell-through"
          badgeText="Watch"
          badgeTone="warning"
        />
        <StatusCard
          label="Near-Expiry Value at Risk"
          value={`₹${(fefoSummary?.near_expiry_value ?? 0).toFixed(2)}`}
          helper={`${fefoSummary?.total_sellable_units ?? 0} total sellable units`}
          badgeText="FEFO"
          badgeTone="neutral"
        />
      </div>

      {showAddForm && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Add Product Batch</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowAddForm(false)}
            >
              Cancel
            </button>
          </div>
          <div className="panel-body">
            {products.length === 0 ? (
              <div className="alert alert-warning">
                No products available in this scope. Create a product in Add Product first.
              </div>
            ) : (
              <form onSubmit={handleCreateBatch} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Product</label>
                    <select
                      className="form-select"
                      value={newBatch.product_id}
                      onChange={(e) =>
                        setNewBatch({ ...newBatch, product_id: e.target.value })
                      }
                      required
                    >
                      <option value="">Select product...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label className="form-label">Batch Number</label>
                    <input
                      className="form-input"
                      value={newBatch.batch_number}
                      onChange={(e) =>
                        setNewBatch({ ...newBatch, batch_number: e.target.value })
                      }
                      placeholder="e.g. B-MLK-2502"
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Initial Quantity</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={newBatch.initial_quantity}
                      onChange={(e) =>
                        setNewBatch({ ...newBatch, initial_quantity: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Manufacturing Date (Optional)</label>
                    <input
                      type="date"
                      className="form-input"
                      value={newBatch.manufacturing_date}
                      onChange={(e) =>
                        setNewBatch({ ...newBatch, manufacturing_date: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Expiry Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={newBatch.expiry_date}
                      onChange={(e) =>
                        setNewBatch({ ...newBatch, expiry_date: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="form-field">
                    <label className="form-label">Date Received</label>
                    <input
                      type="date"
                      className="form-input"
                      value={newBatch.date_received}
                      onChange={(e) =>
                        setNewBatch({ ...newBatch, date_received: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
                <div>
                  <button type="submit" className="btn btn-primary" disabled={creating}>
                    {creating ? 'Saving Batch...' : 'Save Batch'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {adjustTarget && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">
                Adjust Stock — Batch {adjustTarget.batch_number}
              </h2>
              <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                {adjustTarget.product?.name} · Available: {adjustTarget.available_quantity}{' '}
                {adjustTarget.product?.unit || 'units'}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setAdjustTarget(null)}
            >
              Close
            </button>
          </div>
          <div className="panel-body">
            <form onSubmit={handleAdjustSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Movement Type</label>
                  <select
                    className="form-select"
                    value={adjustForm.movement_type}
                    onChange={(e) =>
                      setAdjustForm({ ...adjustForm, movement_type: e.target.value })
                    }
                  >
                    {Object.entries(MOVEMENT_TYPE_LABELS).map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">
                    {adjustForm.movement_type === 'adjusted'
                      ? 'New Exact Physical Count'
                      : 'Quantity'}
                  </label>
                  <input
                    type="number"
                    min={adjustForm.movement_type === 'adjusted' ? '0' : '1'}
                    className="form-input"
                    value={adjustForm.quantity}
                    onChange={(e) =>
                      setAdjustForm({ ...adjustForm, quantity: e.target.value })
                    }
                    required
                  />
                </div>
                {(adjustForm.movement_type === 'wastage' ||
                  adjustForm.movement_type === 'disposed') && (
                  <div className="form-field">
                    <label className="form-label">Wastage Reason</label>
                    <select
                      className="form-select"
                      value={adjustForm.wastage_reason}
                      onChange={(e) =>
                        setAdjustForm({ ...adjustForm, wastage_reason: e.target.value })
                      }
                    >
                      {Object.entries(WASTAGE_REASON_LABELS).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="form-field">
                  <label className="form-label">Notes / Reference</label>
                  <input
                    className="form-input"
                    value={adjustForm.reason}
                    onChange={(e) =>
                      setAdjustForm({ ...adjustForm, reason: e.target.value })
                    }
                    placeholder="e.g. POS daily dispatch or floor count"
                  />
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={adjusting}>
                  {adjusting ? 'Recording...' : 'Record Stock Movement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyTarget && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              Stock Movement Audit — Batch {historyTarget.batch_number}
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setHistoryTarget(null)}
            >
              Close
            </button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Movement</th>
                  <th>Change</th>
                  <th>Prev → New</th>
                  <th>Reason</th>
                  <th>Staff</th>
                </tr>
              </thead>
              <tbody>
                {loadingHistory ? (
                  <tr>
                    <td colSpan={6} style={{ color: 'var(--color-text-muted)' }}>
                      Loading movements...
                    </td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: 'var(--color-text-muted)' }}>
                      No stock movements recorded yet.
                    </td>
                  </tr>
                ) : (
                  movements.map((m) => (
                    <tr key={m.id}>
                      <td>{new Date(m.created_at).toLocaleString()}</td>
                      <td>
                        <span className="badge badge-neutral">{m.movement_type}</span>
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change}
                      </td>
                      <td>
                        {m.previous_quantity} → {m.new_quantity}
                      </td>
                      <td>{m.reason || '—'}</td>
                      <td>{m.performer?.full_name || 'System'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${viewTab === 'fefo' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setViewTab('fefo')}
            >
              FEFO Rotation Queue ({displayedFefo.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewTab === 'expired' ? 'btn-danger' : 'btn-secondary'}`}
              onClick={() => setViewTab('expired')}
            >
              Expired Stock ({displayedExpired.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewTab === 'all' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setViewTab('all')}
            >
              All Batches (Paginated)
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {viewTab === 'fefo' && (
              <select
                className="form-select"
                style={{ width: '150px' }}
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <option value="">All Priorities</option>
                {Object.entries(PRIORITY_META).map(([val, meta]) => (
                  <option key={val} value={val}>
                    {meta.label}
                  </option>
                ))}
              </select>
            )}
            {viewTab === 'all' && (
              <>
                <input
                  type="search"
                  className="form-input"
                  style={{ width: '150px' }}
                  placeholder="Search batch #..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
                <select
                  className="form-select"
                  style={{ width: '140px' }}
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">All Statuses</option>
                  {Object.entries(BATCH_STATUS_META).map(([val, meta]) => (
                    <option key={val} value={val}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </>
            )}
            <select
              className="form-select"
              style={{ width: '180px' }}
              value={productFilter}
              onChange={(e) => {
                const val = e.target.value;
                setProductFilter(val);
                setPage(1);
                if (val) setSearchParams({ productId: val });
                else setSearchParams({});
              }}
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </select>
            {isSuperAdmin && (
              <select
                className="form-select"
                style={{ width: '165px' }}
                value={storeFilter}
                onChange={(e) => {
                  setStoreFilter(e.target.value);
                  setProductFilter('');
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
              onClick={() => {
                setNewBatch((prev) => ({
                  ...prev,
                  product_id: productFilter || products[0]?.id || '',
                }));
                setShowAddForm(true);
              }}
            >
              <Plus size={14} />
              <span>Add Batch</span>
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

        {viewTab === 'expired' && (
          <div style={{ padding: '14px 18px 0' }}>
            <div className="alert alert-danger">
              Expired batches are blocked from sales and must be quarantined or disposed immediately.
            </div>
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          {viewTab === 'fefo' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>FEFO Order</th>
                  <th>Product</th>
                  <th>Batch #</th>
                  {isSuperAdmin && <th>Store</th>}
                  <th>Expiry Date</th>
                  <th>Priority</th>
                  <th>Available Qty</th>
                  <th>Recommended Action</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 9 : 8} style={{ color: 'var(--color-text-muted)' }}>
                      Calculating FEFO queue...
                    </td>
                  </tr>
                ) : displayedFefo.length === 0 ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 9 : 8} style={{ color: 'var(--color-text-muted)' }}>
                      No sellable batches in FEFO queue.
                    </td>
                  </tr>
                ) : (
                  displayedFefo.map((b) => {
                    const pMeta = PRIORITY_META[b.priority] || PRIORITY_META.normal;
                    return (
                      <tr key={b.id}>
                        <td>
                          <span className={`badge ${b.is_rotate_first ? 'badge-warning' : 'badge-neutral'}`}>
                            {b.is_rotate_first ? 'Rotate First (#1)' : `Queue #${b.fefo_rank}`}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{b.product?.name || '—'}</div>
                          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                            {b.product?.sku} · {b.product?.category}
                          </div>
                        </td>
                        <td style={{ fontWeight: 600 }}>{b.batch_number}</td>
                        {isSuperAdmin && <td>{b.store?.code || '—'}</td>}
                        <td>
                          <div>{b.expiry_date}</div>
                          <div>{renderDaysBadge(b.days_remaining)}</div>
                        </td>
                        <td>
                          <span className={`badge badge-${pMeta.tone}`}>{pMeta.label}</span>
                        </td>
                        <td>
                          {b.available_quantity} {b.product?.unit || 'pcs'}
                        </td>
                        <td style={{ maxWidth: '240px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                          {b.recommended_action}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openAdjustPanel(b)}
                            >
                              Adjust
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openHistory(b)}
                            >
                              History
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : viewTab === 'expired' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batch #</th>
                  <th>Product</th>
                  {isSuperAdmin && <th>Store</th>}
                  <th>Expired On</th>
                  <th>Qty Remaining</th>
                  <th>Stock Value</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 7 : 6} style={{ color: 'var(--color-text-muted)' }}>
                      Loading expired batches...
                    </td>
                  </tr>
                ) : displayedExpired.length === 0 ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 7 : 6} style={{ color: 'var(--color-text-muted)' }}>
                      No expired stock pending disposal.
                    </td>
                  </tr>
                ) : (
                  displayedExpired.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 600 }}>{b.batch_number}</td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{b.product?.name || '—'}</div>
                        <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                          {b.product?.sku}
                        </div>
                      </td>
                      {isSuperAdmin && <td>{b.store?.code || '—'}</td>}
                      <td>
                        <div>{b.expiry_date}</div>
                        <div>{renderDaysBadge(b.days_remaining)}</div>
                      </td>
                      <td>
                        <span className="badge badge-danger">
                          {b.available_quantity} {b.product?.unit || 'pcs'}
                        </span>
                      </td>
                      <td>₹{Number(b.stock_value ?? 0).toFixed(2)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => openAdjustPanel(b, 'disposed')}
                        >
                          Record Disposal
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Batch #</th>
                  <th>Product</th>
                  {isSuperAdmin && <th>Store</th>}
                  <th>Mfg Date</th>
                  <th>Expiry Date</th>
                  <th>Shelf Life</th>
                  <th>Available Qty</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 9 : 8} style={{ color: 'var(--color-text-muted)' }}>
                      Loading batches...
                    </td>
                  </tr>
                ) : batches.length === 0 ? (
                  <tr>
                    <td colSpan={isSuperAdmin ? 9 : 8} style={{ color: 'var(--color-text-muted)' }}>
                      No batches found.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => {
                    const statusMeta = BATCH_STATUS_META[b.status] || {
                      label: b.status,
                      tone: 'neutral',
                    };
                    return (
                      <tr key={b.id}>
                        <td style={{ fontWeight: 600 }}>
                          <div>{b.batch_number}</div>
                          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                            Rec: {b.date_received}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 500 }}>{b.product?.name || '—'}</div>
                          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                            {b.product?.sku} · {b.product?.category}
                          </div>
                        </td>
                        {isSuperAdmin && <td>{b.store?.code || '—'}</td>}
                        <td>{b.manufacturing_date || '—'}</td>
                        <td style={{ fontWeight: 500 }}>{b.expiry_date}</td>
                        <td>{renderDaysBadge(b.days_remaining)}</td>
                        <td>
                          {b.available_quantity} / {b.initial_quantity} {b.product?.unit || 'pcs'}
                        </td>
                        <td>
                          <span className={`badge badge-${statusMeta.tone}`}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openAdjustPanel(b)}
                            >
                              Adjust
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openHistory(b)}
                            >
                              History
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>

        {viewTab === 'all' && (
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
              Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total batches)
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
        )}
      </div>
    </div>
  );
}
