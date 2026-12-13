import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScanLine, Upload } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ocrApi, productsApi, storesApi } from '../services/apiClient';
import { ROLES } from '../utils/constants';

export default function OcrScannerPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [stores, setStores] = useState([]);
  const [storeId, setStoreId] = useState(user?.store_id || '');
  const [products, setProducts] = useState([]);

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  const [form, setForm] = useState({
    product_id: '',
    batch_number: '',
    manufacturing_date: '',
    expiry_date: '',
    initial_quantity: '',
    date_received: new Date().toISOString().slice(0, 10),
    confirmed: false,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedBatch, setSavedBatch] = useState(null);

  useEffect(() => {
    if (!isSuperAdmin) return;
    storesApi
      .list({ includeInactive: false })
      .then((res) => setStores(res.data.stores || []))
      .catch(() => {});
  }, [isSuperAdmin]);

  useEffect(() => {
    productsApi
      .list({ storeId: storeId || undefined, limit: 100 })
      .then((res) => {
        const list = res.data.products || [];
        setProducts(list);
        if (list.length > 0 && !list.some((p) => p.id === form.product_id)) {
          setForm((prev) => ({ ...prev, product_id: list[0].id }));
        }
      })
      .catch(() => {});
  }, [storeId]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    setError('');
    setSavedBatch(null);
    setScanResult(null);

    if (!file) {
      setSelectedFile(null);
      setPreviewUrl('');
      return;
    }

    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(file.type)) {
      setError('Unsupported file format. Please select a JPG, JPEG, or PNG image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Image size must be 5 MB or less.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function handleRunScan() {
    if (!selectedFile) {
      setError('Please upload or capture a product label image first.');
      return;
    }

    setScanning(true);
    setError('');
    setSavedBatch(null);

    try {
      const res = await ocrApi.scanLabel(selectedFile);
      const data = res.data;
      setScanResult(data);
      setForm((prev) => ({
        ...prev,
        batch_number: data.batchNumber || prev.batch_number,
        manufacturing_date: data.manufacturingDate || '',
        expiry_date: data.expiryDate || '',
        confirmed: false,
      }));
    } catch (err) {
      setError(err.message || 'Failed to scan product label.');
    } finally {
      setScanning(false);
    }
  }

  async function handleSaveBatch(e) {
    e.preventDefault();
    if (!form.confirmed) {
      setError('Please confirm the extracted or corrected dates before saving.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      const res = await ocrApi.saveVerifiedBatch({
        product_id: form.product_id,
        batch_number: form.batch_number,
        manufacturing_date: form.manufacturing_date || null,
        expiry_date: form.expiry_date,
        initial_quantity: Number(form.initial_quantity),
        date_received: form.date_received,
        label_image_path: scanResult?.labelImagePath || null,
        ocr_raw_text: scanResult?.rawText || null,
        ocr_confidence: scanResult?.ocrConfidence ?? null,
        confirmed: true,
      });

      setSavedBatch(res.data.batch);
      setForm((prev) => ({
        ...prev,
        batch_number: '',
        manufacturing_date: '',
        expiry_date: '',
        initial_quantity: '',
        confirmed: false,
      }));
    } catch (err) {
      setError(err.message || 'Unable to save verified batch.');
    } finally {
      setSaving(false);
    }
  }

  function renderConfidenceBadge(confidence) {
    if (confidence === null || confidence === undefined) {
      return <span className="badge badge-neutral">Confidence N/A</span>;
    }
    if (confidence >= 75) {
      return <span className="badge badge-success">Confidence: {confidence}%</span>;
    }
    if (confidence >= 50) {
      return <span className="badge badge-warning">Confidence: {confidence}%</span>;
    }
    return <span className="badge badge-danger">Low Confidence: {confidence}%</span>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {savedBatch && (
        <div className="alert alert-success" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <span>
            Verified batch <strong>{savedBatch.batch_number}</strong> saved (Expiry: {savedBatch.expiry_date}).
          </span>
          <Link to={`/batches?productId=${savedBatch.product_id}`} className="btn btn-secondary btn-sm">
            View in Batch Management
          </Link>
        </div>
      )}

      <div className="alert alert-info">
        Standard barcodes identify products, not batch expiry dates. Capture or upload a clear photo of the printed <strong>MFG / PKD / EXP / BEST BEFORE</strong> label, then verify the dates before saving.
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '18px',
          alignItems: 'start',
        }}
      >
        {/* Left: Upload & OCR Scan */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">1. Upload Product Label</h2>
            <span className="badge badge-neutral">JPG / PNG (Max 5MB)</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <label
              htmlFor="label-file-input"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                padding: '22px 16px',
                border: '1px dashed var(--color-border-strong)',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--color-bg-subtle)',
                cursor: 'pointer',
                textAlign: 'center',
              }}
            >
              <Upload size={22} color="var(--color-navy-700)" />
              <span style={{ fontWeight: 600, fontSize: '13px' }}>
                {selectedFile ? selectedFile.name : 'Choose or capture a product label image'}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                Supports JPG, JPEG, and PNG
              </span>
              <input
                id="label-file-input"
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                capture="environment"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
            </label>

            {previewUrl && (
              <div
                style={{
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  overflow: 'hidden',
                  backgroundColor: '#000',
                }}
              >
                <img
                  src={previewUrl}
                  alt="Uploaded product label preview"
                  style={{ width: '100%', maxHeight: '280px', objectFit: 'contain', display: 'block' }}
                />
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRunScan}
              disabled={!selectedFile || scanning}
            >
              <ScanLine size={15} />
              <span>{scanning ? 'Extracting Dates via Tesseract OCR...' : 'Extract Dates with OCR'}</span>
            </button>

            {scanResult && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '13px' }}>OCR Output</strong>
                  {renderConfidenceBadge(scanResult.ocrConfidence)}
                </div>

                {scanResult.warnings?.length > 0 && (
                  <div className="alert alert-warning" style={{ fontSize: '12px' }}>
                    {scanResult.warnings.map((w, idx) => (
                      <div key={idx}>{w}</div>
                    ))}
                  </div>
                )}

                {scanResult.candidates?.length > 0 && (
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '6px' }}>
                      Detected Date Candidates (click to apply as Expiry):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {scanResult.candidates.map((c, idx) => (
                        <button
                          key={`${c.isoDate}-${idx}`}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, expiry_date: c.isoDate }))
                          }
                        >
                          {c.isoDate} ({c.rawMatch})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>
                    Raw Extracted Text
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: '10px',
                      backgroundColor: 'var(--color-bg-subtle)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: '11px',
                      maxHeight: '140px',
                      overflowY: 'auto',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {scanResult.rawText || '(No text extracted)'}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Verify & Save to Batch */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">2. Verify &amp; Save Inventory Batch</h2>
            <span className="badge badge-warning">Confirmation Required</span>
          </div>
          <div className="panel-body">
            <form onSubmit={handleSaveBatch} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {isSuperAdmin && (
                <div className="form-field">
                  <label className="form-label">Store Branch</label>
                  <select
                    className="form-select"
                    value={storeId}
                    onChange={(e) => setStoreId(e.target.value)}
                  >
                    <option value="">All Active Stores</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-field">
                <label className="form-label">Product</label>
                <select
                  className="form-select"
                  value={form.product_id}
                  onChange={(e) => setForm({ ...form, product_id: e.target.value })}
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

              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Batch Number</label>
                  <input
                    className="form-input"
                    value={form.batch_number}
                    onChange={(e) => setForm({ ...form, batch_number: e.target.value })}
                    placeholder="e.g. B-MLK-2601"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Quantity Received</label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    value={form.initial_quantity}
                    onChange={(e) => setForm({ ...form, initial_quantity: e.target.value })}
                    placeholder="24"
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Manufacturing Date (Optional)</label>
                  <input
                    type="date"
                    className="form-input"
                    value={form.manufacturing_date}
                    onChange={(e) =>
                      setForm({ ...form, manufacturing_date: e.target.value })
                    }
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Expiry Date (Verify Carefully)</label>
                  <input
                    type="date"
                    className="form-input"
                    value={form.expiry_date}
                    onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                    required
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Date Received</label>
                  <input
                    type="date"
                    className="form-input"
                    value={form.date_received}
                    onChange={(e) => setForm({ ...form, date_received: e.target.value })}
                    required
                  />
                </div>
              </div>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: '10px 12px',
                  backgroundColor: 'var(--color-bg-subtle)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '12px',
                  fontWeight: 500,
                }}
              >
                <input
                  type="checkbox"
                  checked={form.confirmed}
                  onChange={(e) => setForm({ ...form, confirmed: e.target.checked })}
                  style={{ marginTop: '2px' }}
                />
                <span>
                  I have visually verified the physical label and confirm that the manufacturing and expiry dates above are accurate.
                </span>
              </label>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || !form.confirmed || !form.product_id}
              >
                {saving ? 'Saving Verified Batch...' : 'Confirm & Save Batch'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
