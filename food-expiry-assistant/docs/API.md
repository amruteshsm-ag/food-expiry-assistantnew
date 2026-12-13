# API Documentation

Base URL (local development): `http://localhost:5000/api`

All responses use `application/json`.

---

## Health Endpoints

### `GET /api/health`

Verifies that the Express backend is running and reachable.

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "service": "Food Expiry Assistant API",
    "status": "healthy",
    "phase": 2,
    "environment": "development",
    "supabaseConfigured": false,
    "timestamp": "2026-12-12T06:35:00.000Z",
    "uptimeSeconds": 12.4
  }
}
```

### `GET /api/health/db`

Verifies Supabase PostgreSQL connectivity and checks that core Phase 2 tables (`stores`, `products`, `product_batches`) are accessible.

**Response when credentials are not yet configured (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "configured": false,
    "connected": false,
    "status": "not_configured",
    "message": "Supabase credentials are not set in server/.env. Follow docs/SUPABASE_SETUP.md to connect.",
    "checkedAt": "2026-12-12T06:35:00.000Z"
  }
}
```

**Response when connected (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "configured": true,
    "connected": true,
    "status": "healthy",
    "mode": "service_role",
    "counts": {
      "stores": 3,
      "products": 8,
      "batches": 11
    },
    "checkedAt": "2026-12-12T06:35:00.000Z"
  }
}
```

---

## Phase 3 Endpoints (Auth, Stores & Users)

### Authentication (`/api/auth`)

- `GET /api/auth/setup-status` *(Public)* — Returns `{ needsInitialSetup: boolean }`.
- `POST /api/auth/bootstrap` *(Public only when 0 profiles exist)* — Creates the initial Super Admin (`email`, `password`, `fullName`, optional `phone`) and returns `{ session, user }`.
- `POST /api/auth/login` *(Public)* — Signs in with `{ email, password }` via Supabase Auth and returns `{ session, user }`.
- `POST /api/auth/refresh` *(Public)* — Refreshes an expired access token using `{ refresh_token }`.
- `POST /api/auth/logout` *(Bearer token)* — Records logout audit event.
- `GET /api/auth/me` *(Bearer token)* — Returns current user's profile and assigned store.
- `PATCH /api/auth/me` *(Bearer token)* — Updates own `fullName`, `phone`, and/or `newPassword`.

### Store Branches (`/api/stores`)

- `GET /api/stores` *(Bearer token)* — `super_admin` sees all stores; `store_manager` & `inventory_staff` see only their assigned store.
- `GET /api/stores/:id` *(Bearer token)* — Fetch a single store (RLS-enforced).
- `POST /api/stores` *(`super_admin` only)* — Create a store (`code`, `name`, `store_type`, `city`, `state`, `address`).
- `PATCH /api/stores/:id` *(`super_admin` only)* — Update store details or `is_active`.

### User Management (`/api/users`)

- `GET /api/users` *(`super_admin`, `store_manager`)* — Lists users (managers scoped to their own `store_id`).
- `POST /api/users` *(`super_admin`, `store_manager`)* — Creates Auth + Profile user (`store_manager` limited to `inventory_staff` in own store).
- `PATCH /api/users/:id` *(`super_admin`, `store_manager`)* — Updates user profile, role/store (`super_admin`), or active status.

---

## Phase 4 Endpoints (Products & Batches)

All Phase 4 endpoints require `Authorization: Bearer <access_token>` and enforce store-level isolation.

### Products (`/api/products`)

- `GET /api/products` — Paginated product catalog (`page`, `limit`, `search`, `category`, `storageType`, `storeId`) enriched with `sellable_quantity`, `expired_quantity`, `batch_count`, and `earliest_expiry_date`.
- `GET /api/products/:id` — Product detail with all batches ordered by `expiry_date ASC`.
- `POST /api/products` — Creates a retail product (`store_id`, `name`, `sku`, `category`, `unit_price`, `storage_type`, optional `barcode`, `brand`, `unit`, `aisle_location`, `min_stock_level`).
- `PATCH /api/products/:id` — Updates product metadata.
- `DELETE /api/products/:id` *(`super_admin`, `store_manager`)* — Deletes a product when no non-zero open batches remain.

### Batches & Stock Movements (`/api/batches`)

- `GET /api/batches` — Paginated batches ordered by `expiry_date ASC` (`storeId`, `productId`, `status`, `search`, `page`, `limit`).
- `POST /api/batches` — Creates a batch (`product_id`, `batch_number`, `expiry_date`, `initial_quantity`, optional `manufacturing_date`, `date_received`) and logs an initial `received` row in `stock_movements`.
- `PATCH /api/batches/:id` — Updates batch dates, number, status, or verification status.
- `POST /api/batches/:id/adjust` — Adjusts quantity via `movement_type` (`received`, `sold`, `adjusted`, `transferred`, `wastage`, `disposed`), prevents selling expired batches, writes `stock_movements`, and automatically records `wastage_records` for wastage/disposal.
- `GET /api/batches/:id/movements` — Returns movement audit history for a batch.

---

## Phase 5 Endpoints (Expiry Evaluation, FEFO & Configurable Rules)

- `GET /api/expiry/fefo` — Evaluates active batches against applicable store/category rules, returns `fefoQueue` (sellable stock ranked per product by earliest expiry), `expiredBatches` (isolated unsellable stock), and `summary` metrics.
- `POST /api/expiry/recalculate` — Syncs `product_batches.status` in PostgreSQL against active threshold rules.
- `GET /api/expiry/rules` — Lists global and store-specific threshold rules.
- `PUT /api/expiry/rules` *(`super_admin`, `store_manager`)* — Creates or updates threshold rules (`critical_max_days`, `high_max_days`, `medium_max_days`, `low_max_days`).
- `DELETE /api/expiry/rules/:id` *(`super_admin`, `store_manager`)* — Deletes a custom threshold rule.

---

## Phase 6 Endpoints (OCR Label Scanning & Storage)

- `POST /api/ocr/scan` *(Multipart `image` field, JPG/JPEG/PNG <= 5MB)* — Validates image signature, uploads label image to private Supabase Storage bucket `product-labels`, runs Tesseract.js OCR, and returns extracted `manufacturingDate`, `expiryDate`, `batchNumber`, `candidates`, `ocrConfidence`, `warnings`, and `labelImagePath`.
- `POST /api/ocr/save-batch` — Requires `confirmed: true` and saves the verified batch along with OCR metadata (`label_image_path`, `ocr_raw_text`, `ocr_confidence`, `is_date_verified: true`).

---

## Phase 7 Endpoints (Automated Expiry Alerts)

- `GET /api/alerts` — Paginated alerts (`storeId`, `status`, `priority`, `alertType`, `page`, `limit`) with active summary counts (`open`, `acknowledged`, `critical`, `high`, `medium`, `low`).
- `POST /api/alerts/sync` — Scans batches against active expiry rules, auto-resolves superseded alerts, and inserts new alerts without duplicating existing `open`/`acknowledged` events.
- `PATCH /api/alerts/:id` — Updates alert status (`acknowledged`, `resolved`, `dismissed`).

---

## Phase 8 Endpoints (AI Inventory Chat Assistant)

- `GET /api/ai/status` — Returns LLM configuration state (`llmConfigured`, `model`), suggested operational prompts, and decision-support disclaimer.
- `POST /api/ai/chat` — Accepts `{ question, storeId? }`, runs predefined RLS-enforced inventory query tools (`aiInventoryTools.js`) against Supabase, and synthesizes a grounded answer via the configured LLM API (or verified backend analytics fallback when `LLM_API_KEY` is omitted).

---

## Phase 9 Endpoints (Analytics Dashboard & CSV Reports)

- `GET /api/analytics/dashboard` — Returns real-time KPIs (`totalProducts`, `totalInventoryUnits`, `totalActiveBatches`, `expiringWithin7DaysBatches`, `expiredBatchesCount`, `criticalBatchesCount`, `nearExpiryValue`, `recordedWastageUnits`, `recordedWastageLoss`) and chart series (`categoryInventory`, `expiryDistribution`, `expiryTrends`, `storeComparison`, `wastageTrends`).
- `GET /api/analytics/reports?type=near_expiry|expired|category|store|wastage` *(`super_admin`, `store_manager`)* — Returns structured report columns and rows.
- `GET /api/analytics/reports/export?type=...` *(`super_admin`, `store_manager`)* — Streams RFC 4180 CSV export (`text/csv`).
