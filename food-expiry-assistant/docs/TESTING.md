# Testing Instructions

## 1. Automated Unit Tests (Backend)

Runs all deterministic unit tests covering expiry calculation, FEFO ranking, OCR date parsing, alert deduplication, AI tool routing/aggregation, CSV escaping/formula protection, RBAC guards, image signature verification, and rate limiting.

```powershell
cd server
npm test
```

## 2. Database Schema & Connection Check

Verifies `server/.env` Supabase credentials and confirms core tables (`stores`, `profiles`, `products`, `product_batches`) are reachable:

```powershell
cd server
npm run verify:db
```

## 3. Backend API Smoke Test

With the backend server running (default `http://localhost:5000`), verify health endpoints, security headers, 401 authentication enforcement on every protected route, and 404 handling:

```powershell
cd server
npm run test:smoke
```

## 4. Frontend Production Build Check

Verifies React, Vite, and Recharts bundle cleanly without import or syntax errors:

```powershell
cd client
npm run build
```

## 5. Manual End-to-End QA Checklist

1. **Initial Setup & RBAC:**
   - Visit `/login`, create initial **Super Admin**, then create 2 stores in `/stores`.
   - Create a **Store Manager** and **Inventory Staff** user in `/users`.
   - Log in as **Inventory Staff** and verify `/users` is hidden/restricted (`403`) and only their assigned store's inventory is visible.
2. **Batch & FEFO Rotation:**
   - Add a product in `/products/new`, then add 2 batches in `/batches` with different expiry dates.
   - Confirm the **FEFO Rotation Queue** marks the earlier-expiring batch as `Rotate First (#1)` and isolates expired batches in **Expired Stock**.
   - Confirm attempting to record `Sold` on an expired batch is blocked.
3. **OCR Scanner:**
   - Upload a JPG/PNG food label in `/scanner`, verify OCR text/dates & confidence appear, confirm the checkbox, and save to `product_batches`.
4. **Alerts, AI Assistant & CSV Export:**
   - Run **Scan & Sync Alerts** in `/alerts`, run it a second time, and verify duplicate alerts are skipped (`skippedDuplicates`).
   - Ask questions in `/assistant` and inspect **View Verified Records**.
   - Open `/dashboard` (Recharts charts) and `/reports` (download CSV).
