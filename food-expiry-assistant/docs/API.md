# API Documentation

Base URL: `http://localhost:5000/api`

## Phase 1 Endpoints

### `GET /api/health`
Confirms the Express backend is running.

### `GET /api/health/db`
Confirms Supabase PostgreSQL connectivity and verifies the 4 essential tables (`stores`, `profiles`, `products`, `product_batches`).

## Phase 2 Endpoints (Auth & Simple Dashboard)

- `GET /api/auth/setup-status` — Checks whether an initial account setup is required.
- `POST /api/auth/setup` — Creates the first store & manager account (only when `profiles` is empty).
- `POST /api/auth/login` — Email/password login returning JWT session and user profile + store.
- `POST /api/auth/refresh` — Refreshes expired access token.
- `GET /api/auth/me` / `PATCH /api/auth/me` — Read or update current user name/password.
- `GET /api/dashboard` — Returns 4 dashboard counts, expiry overview chart buckets, immediate attention items, and recent inventory entries.

## Phase 3 Endpoints (Inventory & Quick Entry)

- `GET /api/inventory?search=&category=` — Lists store products with sellable/expired quantities and nested active batches ordered by earliest expiry.
- `POST /api/inventory/quick-add` — Fast entry (`product_name`, `category`, `expiry_date`, `quantity`, `quantity_unit`, optional `barcode`, `brand`). Supports decimal quantities (`2.5 kg`, `1.5 L`) and units (`kg`, `g`, `L`, `ml`, `pcs`, `packets`, `boxes`, `bottles`, `dozens`). Automatically reuses existing product by barcode/name or creates a new product with auto-generated `sku` and `batch_number`.
- `POST /api/inventory/products/:id/batches` — Adds a new batch (`expiry_date`, `quantity`, `quantity_unit`) to an existing product without re-entering product details.
- `PATCH /api/inventory/products/:id` / `DELETE /api/inventory/products/:id` — Updates or deletes a product.

## Phase 4 Endpoints (Batch Management & Expiry Calculations)

- `GET /api/batches?productId=&priority=&status=&search=` — Lists batches sorted by earliest expiry date (`FEFO`) with `remaining_days`, `priority` (`Expired`, `Urgent`, `Warning`, `Safe`), `is_sellable`, and `is_rotate_first`.
- `PATCH /api/batches/:id` — Updates batch `quantity` (decimals allowed), `quantity_unit`, `expiry_date`, `batch_number`, or `status` (`active`, `reviewed`, `removed`, `wasted`).
- `POST /api/batches/:id/sell` — Deducts sold `quantity` from a sellable batch (blocks sales on expired batches).
- `DELETE /api/batches/:id` — Deletes a batch record.

## Phase 5 Endpoints (OCR Product Scanning)

- `POST /api/ocr/scan` *(Multipart `image` JPG/JPEG/PNG <= 5MB)* — Runs Tesseract.js OCR and returns extracted `productName`, `matchedProduct`, `expiryDate`, `batchNumber`, `candidates`, `ocrConfidence`, `unclearImage`, and `warnings`.
- `POST /api/ocr/save` — Requires `confirmed: true`; saves confirmed product & batch with `quantity` and `quantity_unit`.

## Phase 6 Endpoints (Expiry Alerts & FEFO Prioritisation)

- `GET /api/alerts?priority=&includeSafe=&includeHandled=&urgentDays=&warningDays=` — Evaluates active batches against configurable day thresholds, returns summary counts (`expired`, `urgent`, `warning`, `safe`, `reviewed`) and FEFO-ordered alert items with `quantity`, `quantity_unit`, `remaining_days`, `priority`, and `recommended_action`.
- `PATCH /api/alerts/:batchId/action` — Marks a batch as `reviewed`, `removed`, or `wasted`.

## Phase 7 Endpoints (Simple AI Chat Assistant)

- `GET /api/ai/status` — Returns LLM configuration state and 6 suggested supermarket queries.
- `POST /api/ai/chat` — Answers `{ question }` using real store rows from Supabase (`product_batches` + `products`), never executing raw SQL or inventing values.

## Phase 8 Verification Notes

- `GET /api/health` reports `phase: 8` when all modules are integrated.
- Automated suite (`npm test` in `server/`) verifies both pure domain logic and HTTP routing, security headers, 404 JSON envelopes, and authentication guards across all routes.
