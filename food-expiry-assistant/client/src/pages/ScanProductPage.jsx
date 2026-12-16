import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScanLine, Upload } from 'lucide-react';
import { inventoryApi, ocrApi } from '../services/apiClient';
import { PRODUCT_CATEGORIES, QUANTITY_UNITS } from '../utils/constants';

export default function ScanProductPage() {
  const [knownProducts, setKnownProducts] = useState([]);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanData, setScanData] = useState(null);

  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState(PRODUCT_CATEGORIES[0]);
  const [expiryDate, setExpiryDate] = useState('');
  const [quantity, setQuantity] = useState('');
  const [quantityUnit, setQuantityUnit] = useState('pcs');
  const [batchNumber, setBatchNumber] = useState('');
  const [confirmed, setConfirmed] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    inventoryApi
      .list()
      .then((res) => setKnownProducts(res.data.products || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function handleFileSelect(e) {
    const selected = e.target.files?.[0];
    setError('');
    setSavedNotice('');
    setScanData(null);
    setConfirmed(false);

    if (!selected) {
      setFile(null);
      setPreviewUrl('');
      return;
    }

    if (!['image/jpeg', 'image/jpg', 'image/png'].includes(selected.type)) {
      setError('Only JPG, JPEG, and PNG images are supported.');
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  }

  async function handleRunOcr() {
    if (!file) {
      setError('Please capture or upload a product label image first.');
      return;
    }

    setScanning(true);
    setError('');
    setSavedNotice('');

    try {
      const res = await ocrApi.scanLabel(file);
      const d = res.data;
      setScanData(d);

      if (d.matchedProduct) {
        setProductName(d.matchedProduct.product_name);
        setCategory(d.matchedProduct.category);
      } else if (d.productName) {
        setProductName(d.productName);
      }

      setExpiryDate(d.expiryDate || '');
      setBatchNumber(d.batchNumber || '');
      setConfirmed(false);
    } catch (err) {
      setError(err.message || 'OCR scan failed.');
    } finally {
      setScanning(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!confirmed) {
      setError('Please confirm the product name and expiry date before saving.');
      return;
    }

    setSaving(true);
    setError('');
    setSavedNotice('');

    try {
      const matched = knownProducts.find(
        (p) => p.product_name.toLowerCase() === productName.trim().toLowerCase()
      );

      const res = await ocrApi.confirmAndSave({
        product_id: matched?.id,
        product_name: productName,
        category,
        expiry_date: expiryDate,
        quantity: Number(quantity),
        quantity_unit: quantityUnit,
        batch_number: batchNumber || undefined,
        ocr_raw_text: scanData?.rawText || undefined,
        confirmed: true,
      });

      const d = res.data;
      setSavedNotice(
        `Saved "${d.product.product_name}" — ${d.batch.quantity} ${d.batch.quantity_unit} (Expiry: ${d.batch.expiry_date}, Batch ${d.batch.batch_number}).`
      );

      setProductName('');
      setExpiryDate('');
      setQuantity('');
      setBatchNumber('');
      setConfirmed(false);
      setScanData(null);
      setFile(null);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
    } catch (err) {
      setError(err.message || 'Unable to save scanned item.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {savedNotice && (
        <div className="alert alert-success" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <span>{savedNotice}</span>
          <Link to="/inventory" className="btn btn-secondary btn-sm">
            View Inventory
          </Link>
        </div>
      )}

      <div className="alert alert-info" style={{ fontSize: '12.5px' }}>
        Capture or upload a clear photo of the printed <strong>EXP / BEST BEFORE</strong> label (barcodes usually do not contain expiry dates). Review and confirm the extracted date before saving.
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '16px',
          alignItems: 'start',
        }}
      >
        {/* Step 1: Capture / Upload & Run Tesseract OCR */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">1. Capture or Upload Label</h2>
            <span className="badge badge-neutral">JPG / PNG</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <label
              htmlFor="ocr-file-input"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '6px',
                padding: '20px 14px',
                border: '1px dashed var(--color-border-strong)',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--color-bg-subtle)',
                cursor: 'pointer',
                textAlign: 'center',
              }}
            >
              <Upload size={20} color="var(--color-navy-700)" />
              <span style={{ fontWeight: 600, fontSize: '13px' }}>
                {file ? file.name : 'Take photo or choose label image'}
              </span>
              <span style={{ fontSize: '11.5px', color: 'var(--color-text-muted)' }}>
                Supports JPG, JPEG, PNG (max 5 MB)
              </span>
              <input
                id="ocr-file-input"
                type="file"
                accept="image/jpeg,image/png,.jpg,.jpeg,.png"
                capture="environment"
                onChange={handleFileSelect}
                style={{ display: 'none' }}
              />
            </label>

            {previewUrl && (
              <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', backgroundColor: '#000' }}>
                <img
                  src={previewUrl}
                  alt="Product label preview"
                  style={{ width: '100%', maxHeight: '240px', objectFit: 'contain', display: 'block' }}
                />
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRunOcr}
              disabled={!file || scanning}
            >
              <ScanLine size={15} />
              <span>{scanning ? 'Reading Label with Tesseract OCR...' : 'Scan Product Label'}</span>
            </button>

            {scanData && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '12.5px' }}>Extracted Text</strong>
                  {scanData.ocrConfidence !== null && (
                    <span
                      className={`badge ${
                        scanData.ocrConfidence >= 70
                          ? 'badge-success'
                          : scanData.ocrConfidence >= 50
                            ? 'badge-warning'
                            : 'badge-danger'
                      }`}
                    >
                      Confidence: {scanData.ocrConfidence}%
                    </span>
                  )}
                </div>

                {scanData.warnings?.length > 0 && (
                  <div className="alert alert-warning" style={{ fontSize: '12px' }}>
                    {scanData.warnings.map((w, idx) => (
                      <div key={idx}>{w}</div>
                    ))}
                  </div>
                )}

                {scanData.candidates?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {scanData.candidates.map((c, idx) => (
                      <button
                        key={`${c.isoDate}-${idx}`}
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setExpiryDate(c.isoDate)}
                      >
                        Use {c.isoDate} ({c.rawMatch})
                      </button>
                    ))}
                  </div>
                )}

                <pre
                  style={{
                    margin: 0,
                    padding: '9px',
                    backgroundColor: 'var(--color-bg-subtle)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '11px',
                    maxHeight: '120px',
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {scanData.rawText || '(No text detected)'}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* Step 2: Confirm Details, Quantity & Unit */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">2. Confirm Details &amp; Save</h2>
            <span className="badge badge-warning">Verify Date</span>
          </div>
          <div className="panel-body">
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-field">
                <label className="form-label" htmlFor="ocr-name">Product Name</label>
                <input
                  id="ocr-name"
                  list="ocr-product-suggestions"
                  className="form-input"
                  value={productName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProductName(val);
                    const match = knownProducts.find(
                      (p) => p.product_name.toLowerCase() === val.trim().toLowerCase()
                    );
                    if (match) {
                      setCategory(match.category);
                      if (match.default_unit) setQuantityUnit(match.default_unit);
                    }
                  }}
                  placeholder="e.g. Paneer or Nandini Milk"
                  required
                />
                <datalist id="ocr-product-suggestions">
                  {knownProducts.map((p) => (
                    <option key={p.id} value={p.product_name} />
                  ))}
                </datalist>
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="ocr-cat">Category</label>
                  <select
                    id="ocr-cat"
                    className="form-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {PRODUCT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="ocr-exp">Expiry Date</label>
                  <input
                    id="ocr-exp"
                    type="date"
                    className="form-input"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    required
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="ocr-qty">Quantity</label>
                  <input
                    id="ocr-qty"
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
                  <label className="form-label" htmlFor="ocr-unit">Unit of Measurement</label>
                  <select
                    id="ocr-unit"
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

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: '9px 11px',
                  backgroundColor: 'var(--color-bg-subtle)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '12px',
                  fontWeight: 500,
                }}
              >
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                  style={{ marginTop: '2px' }}
                />
                <span>
                  I confirm the product name and printed expiry date above are correct.
                </span>
              </label>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || !confirmed}
              >
                {saving ? 'Saving...' : 'Confirm & Save Product'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
