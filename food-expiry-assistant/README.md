# Food Expiry Assistant

A fast, practical retail web application built for supermarkets, grocery stores, and quick-commerce teams (such as Smart Bazaar, More Retail, and Zepto) to record products in 10–15 seconds, scan expiry labels with OCR, monitor expiring batches, follow FEFO rotation, and ask an AI assistant about real stock.

---

## Core Modules (5 Main Screens)

1. **Dashboard** — Essential stock overview, expiring soon, expired stock, immediate attention items, recent entries, and a simple expiry chart.
2. **Inventory** — Quick product entry (`Product Name`, `Category`, `Expiry Date`, `Quantity`, mandatory `Unit of Measurement` with decimal support such as `2.5 kg` and `1.5 L`) + multi-batch management and instant search.
3. **Scan Product** — Capture or upload JPG/JPEG/PNG labels, extract printed expiry dates using Tesseract.js OCR, confirm/correct, and save.
4. **Expiry Alerts** — Automatic classification (`Expired`, `Urgent` 1–3d, `Warning` 4–7d, `Safe` >7d) with FEFO ordering and quick staff actions (`Reviewed`, `Removed`, `Wasted`).
5. **AI Assistant** — Ask natural questions backed by real Supabase queries via secure Express APIs (accessible from the sidebar or top-bar **Ask AI** button).

---

## Project Structure

```text
food-expiry-assistant/
├── client/                     # React + Vite frontend
│   ├── src/
│   │   ├── components/         # Reusable UI components
│   │   ├── context/            # AuthContext
│   │   ├── layouts/            # 5-item sidebar + topbar shell
│   │   ├── pages/              # Login, Dashboard, Inventory, Scan Product, Alerts, AI Assistant
│   │   ├── services/           # REST API helper
│   │   ├── utils/              # Constants and helpers
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── vite.config.js
├── server/                     # Node.js + Express backend
│   ├── config/                 # env.js, supabase.js
│   ├── controllers/            # REST handlers
│   ├── middleware/             # authMiddleware, uploadMiddleware, errorHandler, securityMiddleware
│   ├── routes/                 # API route modules
│   ├── services/               # Database, inventory, expiry, OCR, alerts, AI logic
│   ├── scripts/                # verifyDb.js
│   ├── tests/                  # Unit & HTTP integration tests (node --test)
│   ├── app.js                  # Express app factory
│   ├── server.js               # HTTP server entrypoint
│   └── .env.example
├── docs/                       # API documentation & setup guides
└── supabase/                   # 001_initial_schema.sql .. 004_add_quantity_unit.sql
```

---

## Installation & Setup

### 1. Database Setup (Supabase PostgreSQL)
- **Fresh database**: Run `supabase/001_initial_schema.sql` (and optionally `supabase/002_seed_data.sql`) in Supabase **SQL Editor**, then run `supabase/004_add_quantity_unit.sql` if not already included.
- **Upgrading from an older schema**: Run `supabase/003_migrate_to_simple.sql` followed by `supabase/004_add_quantity_unit.sql` in Supabase **SQL Editor**.
- Copy `server/.env.example` to `server/.env` and fill in `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. Optionally set `LLM_API_KEY`, `LLM_BASE_URL`, and `LLM_MODEL` for AI wording enhancement.

### 2. Install & Run the Backend
```powershell
cd server
npm install
npm run verify:db
npm run dev
```
Runs at `http://localhost:5000` (`GET /api/health` and `GET /api/health/db`).

### 3. Install & Run the Frontend
```powershell
cd client
npm install
npm run dev
```
Runs at `http://localhost:5173`.

### 4. Optional Production Build (Single-Host Mode)
```powershell
cd client
npm run build
```
Set `SERVE_CLIENT=true` in `server/.env` and start the backend with `npm start` from `server/`.

---

## Testing & Verification

### Backend Unit & HTTP Integration Tests
```powershell
cd server
npm test
```
Runs unit tests for expiry classification, FEFO ranking, inventory helpers, decimal quantity/unit validation, OCR parsing, alert classification, AI intent routing, and live HTTP integration checks across `createApp()`.

### Frontend Production Build Check
```powershell
cd client
npm run build
```

### API Reference
See [docs/API.md](docs/API.md) for the complete list of endpoints.
