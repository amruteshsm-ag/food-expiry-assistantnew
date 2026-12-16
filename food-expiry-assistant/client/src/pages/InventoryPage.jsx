import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { batchesApi, inventoryApi } from '../services/apiClient';
import { PRODUCT_CATEGORIES, QUANTITY_UNITS } from '../utils/constants';

const PRIORITY_BADGE = {
  Expired: 'badge-danger',
  Urgent: 'badge-warning',
  Warning: 'badge-warning',
  Safe: 'badge-success',
};

function addDaysIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatRemaining(days) {
  if (days < 0) return `Expired ${Math.abs(days)}d ago`;
  if (days === 0) return 'Today';
  return `${days} days`;
}

export default function InventoryPage() {
  const nameInputRef = useRef(null);

  const [viewTab, setViewTab] = useState('products'); // 'products' | 'batches'
  const [products, setProducts] = useState([]);
  const [allBatches, setAllBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  // Quick entry fields + optional barcode/brand
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [expiryDate, setExpiryDate] = useState('');
  const [quantity, setQuantity] = useState('');
  const [quantityUnit, setQuantityUnit] = useState('pcs');
  const [barcode, setBarcode] = useState('');
  const [brand, setBrand] = useState('');
  const [showOptional, setShowOptional] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Inline product/batch action state
  const [expandedProductId, setExpandedProductId] = useState(null);
  const [addingBatchForId, setAddingBatchForId] = useState(null);
  const [inlineExpiry, setInlineExpiry] = useState('');
  const [inlineQty, setInlineQty] = useState('');
  const [inlineUnit, setInlineUnit] = useState('pcs');
  const [savingInline, setSavingInline] = useState(false);

  const [editingProduct, setEditingProduct] = useState(null);
  const [editingBatch, setEditingBatch] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [invRes, batchRes] = await Promise.all([
        inventoryApi.list({
          search,
          category: categoryFilter || undefined,
        }),
        batchesApi.list({
          search,
          priority: priorityFilter || undefined,
        }),
      ]);
      setProducts(invRes.data.products || []);
      setAllBatches(batchRes.data.batches || []);
    } catch (err) {
      setError(err.message || 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, priorityFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const matchedProduct = useMemo(() => {
    const clean = productName.trim().toLowerCase();
    if (!clean) return null;
    return (
      products.find((p) => p.product_name.toLowerCase() === clean) || null
    );
  }, [productName, products]);

  function handleNameChange(val) {
    setProductName(val);
    const match = products.find(
      (p) => p.product_name.toLowerCase() === val.trim().toLowerCase()
    );
    if (match) {
      setCategory(match.category);
      if (match.default_unit) setQuantityUnit(match.default_unit);
      if (match.brand) setBrand(match.brand);
      if (match.barcode) setBarcode(match.barcode);
    }
  }

  async function handleQuickAdd(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    try {
      const res = await inventoryApi.quickAdd({
        product_id: matchedProduct?.id,
        product_name: productName,
        category,
        expiry_date: expiryDate,
        quantity: Number(quantity),
        quantity_unit: quantityUnit,
        barcode: barcode || undefined,
        brand: brand || undefined,
      });

      const d = res.data;
      setNotice(
        d.createdNewProduct
          ? `Added "${d.product.product_name}" — ${d.batch.quantity} ${d.batch.quantity_unit} (Batch ${d.batch.batch_number}).`
          : `Added batch ${d.batch.batch_number} (${d.batch.quantity} ${d.batch.quantity_unit}) to "${d.product.product_name}".`
      );

      setProductName('');
      setExpiryDate('');
      setQuantity('');
      setBarcode('');
      setBrand('');
      await loadData();
      nameInputRef.current?.focus();
    } catch (err) {
      setError(err.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveInlineBatch(e, product) {
    e.preventDefault();
    setSavingInline(true);
    setError('');
    setNotice('');

    try {
      const res = await inventoryApi.addBatch(product.id, {
        expiry_date: inlineExpiry,
        quantity: Number(inlineQty),
        quantity_unit: inlineUnit,
      });
      setNotice(
        `Added batch ${res.data.batch.batch_number} (${res.data.batch.quantity} ${res.data.batch.quantity_unit}) to "${product.product_name}".`
      );
      setAddingBatchForId(null);
      setInlineExpiry('');
      setInlineQty('');
      setExpandedProductId(product.id);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to add batch.');
    } finally {
      setSavingInline(false);
    }
  }

  async function handleSaveEditProduct(e) {
    e.preventDefault();
    if (!editingProduct) return;
    setError('');
    setNotice('');
    try {
      await inventoryApi.updateProduct(editingProduct.id, {
        product_name: editingProduct.product_name,
        category: editingProduct.category,
        barcode: editingProduct.barcode,
        brand: editingProduct.brand,
      });
      setNotice(`Updated "${editingProduct.product_name}".`);
      setEditingProduct(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update product.');
    }
  }

  async function handleDeleteProduct(product) {
    if (!window.confirm(`Delete "${product.product_name}" and its batches?`)) {
      return;
    }
    setError('');
    setNotice('');
    try {
      await inventoryApi.deleteProduct(product.id);
      setNotice(`Deleted "${product.product_name}".`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to delete product.');
    }
  }

  async function handleSaveEditBatch(e) {
    e.preventDefault();
    if (!editingBatch) return;
    setError('');
    setNotice('');
    try {
      await batchesApi.update(editingBatch.id, {
        quantity: Number(editingBatch.quantity),
        quantity_unit: editingBatch.quantity_unit,
        expiry_date: editingBatch.expiry_date,
        status: editingBatch.status,
      });
      setNotice(`Updated batch ${editingBatch.batch_number}.`);
      setEditingBatch(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update batch.');
    }
  }

  async function handleBatchStatus(batch, status) {
    setError('');
    setNotice('');
    try {
      await batchesApi.update(batch.id, { status });
      setNotice(`Batch ${batch.batch_number} marked as ${status}.`);
      await loadData();
    } catch (err) {
      setError(err.message || 'Failed to update batch status.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {/* Quick Product Entry */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Quick Product Entry</h2>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              Store, date received, batch number, and SKU are handled automatically.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowOptional((prev) => !prev)}
          >
            {showOptional ? 'Hide Optional Fields' : '+ Optional Barcode / Brand'}
          </button>
        </div>

        <div className="panel-body">
          <form onSubmit={handleQuickAdd} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="quick-name">1. Product Name</label>
                <input
                  id="quick-name"
                  ref={nameInputRef}
                  list="store-product-suggestions"
                  className="form-input"
                  value={productName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Paneer"
                  required
                />
                <datalist id="store-product-suggestions">
                  {products.map((p) => (
                    <option key={p.id} value={p.product_name} />
                  ))}
                </datalist>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="quick-category">2. Category</label>
                <select
                  id="quick-category"
                  className="form-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={Boolean(matchedProduct)}
                >
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="quick-expiry">3. Expiry Date</label>
                <input
                  id="quick-expiry"
                  type="date"
                  className="form-input"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  required
                />
                <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                  {[3, 7, 30].map((d) => (
                    <button
                      key={d}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '2px 7px', fontSize: '11px' }}
                      onClick={() => setExpiryDate(addDaysIso(d))}
                    >
                      +{d}d
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="quick-qty">4. Quantity</label>
                <input
                  id="quick-qty"
                  type="number"
                  step="any"
                  min="0.01"
                  className="form-input"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  placeholder="e.g. 25 or 2.5"
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="quick-unit">5. Unit of Measurement</label>
                <select
                  id="quick-unit"
                  className="form-select"
                  value={quantityUnit}
                  onChange={(e) => setQuantityUnit(e.target.value)}
                  required
                >
                  {QUANTITY_UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {matchedProduct && (
              <div className="alert alert-success" style={{ padding: '7px 12px', fontSize: '12px' }}>
                Existing product matched (<strong>{matchedProduct.product_name}</strong>) — saving will add a new batch without creating a duplicate product.
              </div>
            )}

            {showOptional && (
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="quick-barcode">Barcode (Optional)</label>
                  <input
                    id="quick-barcode"
                    className="form-input"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="e.g. 8901234001001"
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="quick-brand">Brand (Optional)</label>
                  <input
                    id="quick-brand"
                    className="form-input"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Amul"
                  />
                </div>
              </div>
            )}

            <div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Plus size={15} />
                <span>
                  {saving
                    ? 'Saving...'
                    : matchedProduct
                      ? 'Add New Batch to Existing Product'
                      : 'Save Product & Batch'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Edit Product Panel */}
      {editingProduct && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Edit Product: {editingProduct.product_name}</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditingProduct(null)}
            >
              Cancel
            </button>
          </div>
          <div className="panel-body">
            <form onSubmit={handleSaveEditProduct} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Product Name</label>
                  <input
                    className="form-input"
                    value={editingProduct.product_name}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, product_name: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Category</label>
                  <select
                    className="form-select"
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, category: e.target.value })
                    }
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Barcode</label>
                  <input
                    className="form-input"
                    value={editingProduct.barcode || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, barcode: e.target.value })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Brand</label>
                  <input
                    className="form-input"
                    value={editingProduct.brand || ''}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, brand: e.target.value })
                    }
                  />
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-primary btn-sm">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Batch Panel */}
      {editingBatch && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              Edit Batch {editingBatch.batch_number}
              {editingBatch.product?.product_name ? ` — ${editingBatch.product.product_name}` : ''}
            </h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditingBatch(null)}
            >
              Cancel
            </button>
          </div>
          <div className="panel-body">
            <form onSubmit={handleSaveEditBatch} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Quantity</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    className="form-input"
                    value={editingBatch.quantity}
                    onChange={(e) =>
                      setEditingBatch({ ...editingBatch, quantity: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Unit</label>
                  <select
                    className="form-select"
                    value={editingBatch.quantity_unit || 'pcs'}
                    onChange={(e) =>
                      setEditingBatch({ ...editingBatch, quantity_unit: e.target.value })
                    }
                  >
                    {QUANTITY_UNITS.map((u) => (
                      <option key={u.value} value={u.value}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Expiry Date</label>
                  <input
                    type="date"
                    className="form-input"
                    value={editingBatch.expiry_date}
                    onChange={(e) =>
                      setEditingBatch({ ...editingBatch, expiry_date: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Status</label>
                  <select
                    className="form-select"
                    value={editingBatch.status}
                    onChange={(e) =>
                      setEditingBatch({ ...editingBatch, status: e.target.value })
                    }
                  >
                    <option value="active">Active</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="removed">Removed</option>
                    <option value="wasted">Wasted</option>
                  </select>
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-primary btn-sm">
                  Save Batch Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inventory & Batches List */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${viewTab === 'products' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setViewTab('products')}
            >
              Products ({products.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewTab === 'batches' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setViewTab('batches')}
            >
              All Batches — FEFO ({allBatches.length})
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="search"
              className="form-input"
              style={{ width: '210px' }}
              placeholder="Search product, brand, batch..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {viewTab === 'products' ? (
              <select
                className="form-select"
                style={{ width: '150px' }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="">All Categories</option>
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <select
                className="form-select"
                style={{ width: '145px' }}
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
              >
                <option value="">All Priorities</option>
                <option value="Expired">Expired</option>
                <option value="Urgent">Urgent (0–3d)</option>
                <option value="Warning">Warning (4–7d)</option>
                <option value="Safe">Safe (&gt;7d)</option>
              </select>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          {viewTab === 'products' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Sellable Qty</th>
                  <th>Expired Qty</th>
                  <th>Earliest Expiry</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} style={{ color: 'var(--color-text-muted)' }}>
                      Loading inventory...
                    </td>
                  </tr>
                ) : products.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ color: 'var(--color-text-muted)' }}>
                      No products found. Use Quick Product Entry above to add your first item.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => {
                    const isExpanded = expandedProductId === p.id;
                    const isAddingBatch = addingBatchForId === p.id;

                    return (
                      <React.Fragment key={p.id}>
                        <tr>
                          <td>
                            <div style={{ fontWeight: 600 }}>{p.product_name}</div>
                            <div style={{ fontSize: '11.5px', color: 'var(--color-text-muted)' }}>
                              {p.brand || 'No brand'}
                              {p.barcode ? ` · ${p.barcode}` : ''}
                            </div>
                          </td>
                          <td>{p.category}</td>
                          <td>
                            <span className="badge badge-success">
                              {p.sellable_display || `${p.sellable_quantity} ${p.default_unit || 'pcs'}`}
                            </span>
                          </td>
                          <td>
                            {p.expired_quantity > 0 ? (
                              <span className="badge badge-danger">
                                {p.expired_display || p.expired_quantity} expired
                              </span>
                            ) : (
                              <span style={{ color: 'var(--color-text-muted)' }}>0</span>
                            )}
                          </td>
                          <td>
                            {p.earliest_expiry ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>{p.earliest_expiry}</span>
                                <span
                                  className={`badge ${
                                    PRIORITY_BADGE[p.priority] || 'badge-neutral'
                                  }`}
                                >
                                  {p.priority}
                                </span>
                              </div>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => {
                                  setAddingBatchForId(isAddingBatch ? null : p.id);
                                  setInlineExpiry('');
                                  setInlineQty('');
                                  setInlineUnit(p.default_unit || 'pcs');
                                }}
                              >
                                + Add Batch
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() =>
                                  setExpandedProductId(isExpanded ? null : p.id)
                                }
                              >
                                Batches ({p.batch_count})
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setEditingProduct(p)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger btn-sm"
                                onClick={() => handleDeleteProduct(p)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isAddingBatch && (
                          <tr>
                            <td colSpan={6} style={{ backgroundColor: 'var(--color-bg-subtle)' }}>
                              <form
                                onSubmit={(e) => handleSaveInlineBatch(e, p)}
                                style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', flexWrap: 'wrap' }}
                              >
                                <div className="form-field">
                                  <label className="form-label">New Batch Expiry Date</label>
                                  <input
                                    type="date"
                                    className="form-input"
                                    value={inlineExpiry}
                                    onChange={(e) => setInlineExpiry(e.target.value)}
                                    required
                                  />
                                </div>
                                <div className="form-field">
                                  <label className="form-label">Quantity</label>
                                  <input
                                    type="number"
                                    step="any"
                                    min="0.01"
                                    className="form-input"
                                    style={{ width: '110px' }}
                                    value={inlineQty}
                                    onChange={(e) => setInlineQty(e.target.value)}
                                    placeholder="e.g. 2.5"
                                    required
                                  />
                                </div>
                                <div className="form-field">
                                  <label className="form-label">Unit</label>
                                  <select
                                    className="form-select"
                                    style={{ width: '150px' }}
                                    value={inlineUnit}
                                    onChange={(e) => setInlineUnit(e.target.value)}
                                    required
                                  >
                                    {QUANTITY_UNITS.map((u) => (
                                      <option key={u.value} value={u.value}>
                                        {u.label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <button
                                  type="submit"
                                  className="btn btn-primary btn-sm"
                                  disabled={savingInline}
                                >
                                  {savingInline ? 'Saving...' : 'Save Batch'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setAddingBatchForId(null)}
                                >
                                  Cancel
                                </button>
                              </form>
                            </td>
                          </tr>
                        )}

                        {isExpanded && (
                          <tr>
                            <td colSpan={6} style={{ backgroundColor: 'var(--color-bg-subtle)', padding: '10px 18px' }}>
                              {p.batches.length === 0 ? (
                                <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                                  No active batches for this product.
                                </div>
                              ) : (
                                <table className="data-table" style={{ backgroundColor: '#fff', border: '1px solid var(--color-border)' }}>
                                  <thead>
                                    <tr>
                                      <th>Batch #</th>
                                      <th>Quantity</th>
                                      <th>Expiry Date</th>
                                      <th>Remaining</th>
                                      <th>Priority</th>
                                      <th>Actions</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {p.batches.map((b) => (
                                      <tr key={b.id}>
                                        <td style={{ fontWeight: 600 }}>{b.batch_number}</td>
                                        <td>
                                          {b.quantity} {b.quantity_unit || 'pcs'}
                                        </td>
                                        <td>{b.expiry_date}</td>
                                        <td>{formatRemaining(b.remaining_days)}</td>
                                        <td>
                                          <span
                                            className={`badge ${
                                              PRIORITY_BADGE[b.priority] || 'badge-neutral'
                                            }`}
                                          >
                                            {b.priority}
                                          </span>
                                        </td>
                                        <td>
                                          <div style={{ display: 'flex', gap: '6px' }}>
                                            <button
                                              type="button"
                                              className="btn btn-secondary btn-sm"
                                              onClick={() => setEditingBatch({ ...b, product: p })}
                                            >
                                              Edit
                                            </button>
                                            <button
                                              type="button"
                                              className="btn btn-secondary btn-sm"
                                              onClick={() => handleBatchStatus(b, 'removed')}
                                            >
                                              Remove
                                            </button>
                                            <button
                                              type="button"
                                              className="btn btn-danger btn-sm"
                                              onClick={() => handleBatchStatus(b, 'wasted')}
                                            >
                                              Wasted
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>FEFO</th>
                  <th>Product &amp; Batch #</th>
                  <th>Quantity</th>
                  <th>Expiry Date</th>
                  <th>Remaining</th>
                  <th>Priority</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={7} style={{ color: 'var(--color-text-muted)' }}>
                      Loading batches...
                    </td>
                  </tr>
                ) : allBatches.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ color: 'var(--color-text-muted)' }}>
                      No batches match this filter.
                    </td>
                  </tr>
                ) : (
                  allBatches.map((b) => (
                    <tr key={b.id}>
                      <td>
                        {b.is_expired ? (
                          <span className="badge badge-danger">Do Not Sell</span>
                        ) : b.is_rotate_first ? (
                          <span className="badge badge-warning">Rotate First (#1)</span>
                        ) : (
                          <span className="badge badge-neutral">Queue #{b.fefo_rank}</span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{b.product?.product_name || '—'}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--color-text-muted)' }}>
                          {b.batch_number} · {b.product?.category}
                        </div>
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {b.quantity} {b.quantity_unit || 'pcs'}
                      </td>
                      <td>{b.expiry_date}</td>
                      <td>{formatRemaining(b.remaining_days)}</td>
                      <td>
                        <span
                          className={`badge ${
                            PRIORITY_BADGE[b.priority] || 'badge-neutral'
                          }`}
                        >
                          {b.priority}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setEditingBatch(b)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleBatchStatus(b, 'removed')}
                          >
                            Remove
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleBatchStatus(b, 'wasted')}
                          >
                            Wasted
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
