import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { productsApi, storesApi } from '../services/apiClient';
import {
  PRODUCT_CATEGORIES,
  ROLES,
  STORAGE_TYPE_LABELS,
} from '../utils/constants';

export default function InventoryManagementPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const canDelete =
    user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.STORE_MANAGER;

  const [products, setProducts] = useState([]);
  const [stores, setStores] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [storageFilter, setStorageFilter] = useState('');
  const [storeFilter, setStoreFilter] = useState('');
  const [page, setPage] = useState(1);

  const [editingProduct, setEditingProduct] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [prodRes, storeRes] = await Promise.all([
        productsApi.list({
          storeId: storeFilter || undefined,
          category: categoryFilter || undefined,
          storageType: storageFilter || undefined,
          search,
          page,
          limit: 15,
        }),
        isSuperAdmin ? storesApi.list({ includeInactive: false }) : Promise.resolve(null),
      ]);
      setProducts(prodRes.data.products || []);
      setPagination(prodRes.data.pagination || { page: 1, total: 0, totalPages: 1 });
      if (storeRes) {
        setStores(storeRes.data.stores || []);
      }
    } catch (err) {
      setError(err.message || 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, categoryFilter, storageFilter, search, page, isSuperAdmin]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingEdit(true);
    setError('');
    setNotice('');

    try {
      await productsApi.update(editingProduct.id, {
        name: editingProduct.name,
        sku: editingProduct.sku,
        barcode: editingProduct.barcode,
        category: editingProduct.category,
        brand: editingProduct.brand,
        unit: editingProduct.unit,
        unit_price: editingProduct.unit_price,
        storage_type: editingProduct.storage_type,
        aisle_location: editingProduct.aisle_location,
        min_stock_level: editingProduct.min_stock_level,
      });
      setNotice(`Updated product "${editingProduct.name}".`);
      setEditingProduct(null);
      await loadProducts();
    } catch (err) {
      setError(err.message || 'Failed to update product.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(product) {
    if (!window.confirm(`Delete product "${product.name}" (${product.sku})?`)) {
      return;
    }
    setError('');
    setNotice('');
    try {
      await productsApi.remove(product.id);
      setNotice(`Deleted product "${product.name}".`);
      await loadProducts();
    } catch (err) {
      setError(err.message || 'Unable to delete product.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {editingProduct && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Edit Product: {editingProduct.name}</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setEditingProduct(null)}
            >
              Cancel
            </button>
          </div>
          <div className="panel-body">
            <form onSubmit={handleSaveEdit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Product Name</label>
                  <input
                    className="form-input"
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, name: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">SKU</label>
                  <input
                    className="form-input"
                    value={editingProduct.sku}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, sku: e.target.value })
                    }
                    required
                  />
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
                  <label className="form-label">Category</label>
                  <select
                    className="form-select"
                    value={editingProduct.category}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, category: e.target.value })
                    }
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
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
                <div className="form-field">
                  <label className="form-label">Unit Price (INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input"
                    value={editingProduct.unit_price}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, unit_price: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Storage Type</label>
                  <select
                    className="form-select"
                    value={editingProduct.storage_type}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, storage_type: e.target.value })
                    }
                  >
                    {Object.entries(STORAGE_TYPE_LABELS).map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="form-field">
                  <label className="form-label">Aisle / Shelf Location</label>
                  <input
                    className="form-input"
                    value={editingProduct.aisle_location || ''}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        aisle_location: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Product Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h2 className="panel-title">Product Catalog &amp; Stock Overview</h2>
            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
              Sellable stock excludes expired, quarantined, and disposed batches.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="search"
              className="form-input"
              style={{ width: '210px' }}
              placeholder="Search name, SKU, barcode..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
            <select
              className="form-select"
              style={{ width: '160px' }}
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Categories</option>
              {PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              className="form-select"
              style={{ width: '150px' }}
              value={storageFilter}
              onChange={(e) => {
                setStorageFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Storage Types</option>
              {Object.entries(STORAGE_TYPE_LABELS).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </select>
            {isSuperAdmin && (
              <select
                className="form-select"
                style={{ width: '185px' }}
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
            <Link to="/products/new" className="btn btn-primary">
              <Plus size={14} />
              <span>Add Product</span>
            </Link>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={loadProducts}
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
                <th>SKU</th>
                <th>Product</th>
                <th>Category</th>
                <th>Storage</th>
                <th>Unit Price</th>
                {isSuperAdmin && <th>Store</th>}
                <th>Sellable Qty</th>
                <th>Expired Qty</th>
                <th>Earliest Expiry</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isSuperAdmin ? 10 : 9} style={{ color: 'var(--color-text-muted)' }}>
                    Loading inventory...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={isSuperAdmin ? 10 : 9} style={{ color: 'var(--color-text-muted)' }}>
                    No products matched your filters. Add a product to begin tracking batches.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id}>
                    <td style={{ fontWeight: 600 }}>{p.sku}</td>
                    <td>
                      <div style={{ fontWeight: 500 }}>{p.name}</div>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                        {p.brand || 'Unbranded'}
                        {p.aisle_location ? ` · ${p.aisle_location}` : ''}
                      </div>
                    </td>
                    <td>{p.category}</td>
                    <td>{STORAGE_TYPE_LABELS[p.storage_type] || p.storage_type}</td>
                    <td>₹{Number(p.unit_price).toFixed(2)}</td>
                    {isSuperAdmin && (
                      <td>{p.store ? `${p.store.code}` : '—'}</td>
                    )}
                    <td>
                      <span
                        className={`badge ${
                          p.sellable_quantity <= p.min_stock_level
                            ? 'badge-warning'
                            : 'badge-success'
                        }`}
                      >
                        {p.sellable_quantity} {p.unit} ({p.active_batch_count} batches)
                      </span>
                    </td>
                    <td>
                      {p.expired_quantity > 0 ? (
                        <span className="badge badge-danger">
                          {p.expired_quantity} {p.unit}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--color-text-muted)' }}>0</span>
                      )}
                    </td>
                    <td>{p.earliest_expiry_date || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <Link
                          to={`/batches?productId=${p.id}`}
                          className="btn btn-secondary btn-sm"
                        >
                          Batches
                        </Link>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setEditingProduct(p)}
                        >
                          Edit
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDelete(p)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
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
            Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total products)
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
