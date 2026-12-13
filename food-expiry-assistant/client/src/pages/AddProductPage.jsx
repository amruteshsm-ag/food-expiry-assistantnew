import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { batchesApi, productsApi, storesApi } from '../services/apiClient';
import {
  PRODUCT_CATEGORIES,
  ROLES,
  STORAGE_TYPE_LABELS,
} from '../utils/constants';

export default function AddProductPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [stores, setStores] = useState([]);
  const [loadingStores, setLoadingStores] = useState(isSuperAdmin);
  const [form, setForm] = useState({
    store_id: user?.store_id || '',
    name: '',
    sku: '',
    barcode: '',
    category: PRODUCT_CATEGORIES[0],
    brand: '',
    unit: 'pcs',
    unit_price: '',
    storage_type: 'ambient',
    aisle_location: '',
    min_stock_level: '10',
  });

  const [includeInitialBatch, setIncludeInitialBatch] = useState(true);
  const [batchForm, setBatchForm] = useState({
    batch_number: '',
    manufacturing_date: '',
    expiry_date: '',
    initial_quantity: '',
    date_received: new Date().toISOString().slice(0, 10),
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isSuperAdmin) return;
    setLoadingStores(true);
    storesApi
      .list({ includeInactive: false })
      .then((res) => {
        const list = res.data.stores || [];
        setStores(list);
        if (list.length > 0) {
          setForm((prev) => (prev.store_id ? prev : { ...prev, store_id: list[0].id }));
        }
      })
      .catch((err) => {
        setError(err.message || 'Failed to load store branches.');
      })
      .finally(() => {
        setLoadingStores(false);
      });
  }, [isSuperAdmin]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const productPayload = {
        ...form,
        store_id: isSuperAdmin ? form.store_id : user.store_id,
      };
      const prodRes = await productsApi.create(productPayload);
      const createdProduct = prodRes.data.product;

      if (includeInitialBatch) {
        await batchesApi.create({
          product_id: createdProduct.id,
          batch_number: batchForm.batch_number,
          manufacturing_date: batchForm.manufacturing_date || null,
          expiry_date: batchForm.expiry_date,
          initial_quantity: Number(batchForm.initial_quantity),
          date_received: batchForm.date_received,
        });
      }

      navigate(`/batches?productId=${createdProduct.id}`);
    } catch (err) {
      setError(err.message || 'Failed to save product.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="panel" style={{ maxWidth: '860px' }}>
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Add Retail Product</h2>
          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
            Expiry dates are recorded per delivery batch, never directly on the product record.
          </div>
        </div>
        <Link to="/inventory" className="btn btn-secondary btn-sm">
          Back to Inventory
        </Link>
      </div>

      <div className="panel-body">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {error && <div className="alert alert-danger">{error}</div>}
          {isSuperAdmin && !loadingStores && stores.length === 0 && (
            <div className="alert alert-warning" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <span>
                No active store branches exist yet. Create a store branch before adding products.
              </span>
              <Link to="/stores" className="btn btn-primary btn-sm">
                Go to Store Management
              </Link>
            </div>
          )}

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="prod-store">Store Branch</label>
              {isSuperAdmin ? (
                <select
                  id="prod-store"
                  className="form-select"
                  value={form.store_id}
                  onChange={(e) => setForm({ ...form, store_id: e.target.value })}
                  required
                >
                  <option value="">Select store branch...</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="prod-store"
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
              <label className="form-label" htmlFor="prod-name">Product Name</label>
              <input
                id="prod-name"
                className="form-input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Nandini GoodLife Toned Milk 1L"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-sku">SKU</label>
              <input
                id="prod-sku"
                className="form-input"
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="e.g. DAI-1001"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-barcode">Barcode (EAN / UPC)</label>
              <input
                id="prod-barcode"
                className="form-input"
                value={form.barcode}
                onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                placeholder="e.g. 8901234001001"
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-category">Category</label>
              <select
                id="prod-category"
                className="form-select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-brand">Brand</label>
              <input
                id="prod-brand"
                className="form-input"
                value={form.brand}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="e.g. Nandini"
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-price">Unit Price (INR)</label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                value={form.unit_price}
                onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                placeholder="68.00"
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-unit">Unit of Measure</label>
              <select
                id="prod-unit"
                className="form-select"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              >
                <option value="pcs">pcs</option>
                <option value="pack">pack</option>
                <option value="cup">cup</option>
                <option value="box">box</option>
                <option value="kg">kg</option>
                <option value="L">L</option>
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-storage">Storage Type</label>
              <select
                id="prod-storage"
                className="form-select"
                value={form.storage_type}
                onChange={(e) => setForm({ ...form, storage_type: e.target.value })}
              >
                {Object.entries(STORAGE_TYPE_LABELS).map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-aisle">Aisle / Chiller Location</label>
              <input
                id="prod-aisle"
                className="form-input"
                value={form.aisle_location}
                onChange={(e) => setForm({ ...form, aisle_location: e.target.value })}
                placeholder="e.g. Chiller A2"
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="prod-min">Minimum Stock Threshold</label>
              <input
                id="prod-min"
                type="number"
                min="0"
                className="form-input"
                value={form.min_stock_level}
                onChange={(e) => setForm({ ...form, min_stock_level: e.target.value })}
              />
            </div>
          </div>

          <div
            style={{
              paddingTop: '14px',
              borderTop: '1px solid var(--color-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '13px' }}>
              <input
                type="checkbox"
                checked={includeInitialBatch}
                onChange={(e) => setIncludeInitialBatch(e.target.checked)}
              />
              <span>Add initial inventory batch now (recommended)</span>
            </label>

            {includeInitialBatch && (
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="batch-num">Batch Number</label>
                  <input
                    id="batch-num"
                    className="form-input"
                    value={batchForm.batch_number}
                    onChange={(e) =>
                      setBatchForm({ ...batchForm, batch_number: e.target.value })
                    }
                    placeholder="e.g. B-MLK-2501"
                    required={includeInitialBatch}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="batch-qty">Initial Quantity</label>
                  <input
                    id="batch-qty"
                    type="number"
                    min="0"
                    className="form-input"
                    value={batchForm.initial_quantity}
                    onChange={(e) =>
                      setBatchForm({ ...batchForm, initial_quantity: e.target.value })
                    }
                    placeholder="40"
                    required={includeInitialBatch}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="batch-mfg">Manufacturing Date (Optional)</label>
                  <input
                    id="batch-mfg"
                    type="date"
                    className="form-input"
                    value={batchForm.manufacturing_date}
                    onChange={(e) =>
                      setBatchForm({ ...batchForm, manufacturing_date: e.target.value })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="batch-exp">Expiry Date</label>
                  <input
                    id="batch-exp"
                    type="date"
                    className="form-input"
                    value={batchForm.expiry_date}
                    onChange={(e) =>
                      setBatchForm({ ...batchForm, expiry_date: e.target.value })
                    }
                    required={includeInitialBatch}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="batch-rec">Date Received</label>
                  <input
                    id="batch-rec"
                    type="date"
                    className="form-input"
                    value={batchForm.date_received}
                    onChange={(e) =>
                      setBatchForm({ ...batchForm, date_received: e.target.value })
                    }
                    required={includeInitialBatch}
                  />
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving Product...' : 'Save Product'}
            </button>
            <Link to="/inventory" className="btn btn-secondary">
              Cancel
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
