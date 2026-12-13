# Food Expiry Assistant

**AI-Powered Retail Food Expiry Prediction and Inventory Intelligence System**

An enterprise retail inventory management platform built for supermarkets, grocery retail chains, warehouses, and quick-commerce dark stores (such as Smart Bazaar, More Retail, and Zepto) to track batch-level expiry dates, enforce FEFO (First Expired, First Out) rotation, scan product labels via Tesseract.js OCR, automate deduplicated expiry alerts, query real stock via a tool-grounded AI assistant, and export analytics reports.

---

## Technology Stack

- **Frontend:** React.js (Vite), JavaScript, HTML5, CSS3, Recharts, Lucide Icons
- **Backend:** Node.js, Express.js REST APIs, Multer (validated uploads)
- **Database, Auth & Storage:** Supabase PostgreSQL (with RLS), Supabase Authentication, Supabase Storage
- **OCR:** Tesseract.js (`eng` printed label extraction + human verification workflow)
- **AI Assistant:** Backend-only LLM API integration grounded by validated Supabase queries (with deterministic analytics fallback)

---

## Project Folder Structure

```
food-expiry-assistant/
├── client/                     # React + Vite SPA
│   ├── src/
│   │   ├── components/         # ProtectedRoute, StatusCard
│   │   ├── context/            # AuthContext
│   │   ├── hooks/              # useAuth
│   │   ├── layouts/            # AppLayout (enterprise sidebar + topbar)
│   │   ├── pages/              # Dashboard, Inventory, AddProduct, Batches/FEFO,
│   │   │                       # OCR Scanner, Alerts, AI Assistant, Reports,
│   │   │                       # Users, Stores, Settings, Profile, Login
│   │   ├── services/           # apiClient (JWT auto-refresh & API modules)
│   │   └── utils/              # Constants, role/priority metadata
│   ├── vercel.json             # SPA rewrite rule for Vercel deployment
│   └── vite.config.js          # Dev proxy + manualChunks production build
├── server/                     # Node.js + Express REST API
│   ├── config/                 # env.js, supabase.js
│   ├── controllers/            # REST request/response handlers
│   ├── middleware/             # authMiddleware, securityMiddleware, uploadMiddleware, errorHandler
│   ├── routes/                 # /api/health, /auth, /stores, /users, /products,
│   │                           # /batches, /expiry, /ocr, /alerts, /ai, /analytics
│   ├── scripts/                # verifyDb.js, createAdmin.js, smokeTest.js
│   ├── services/               # Business logic, FEFO engine, OCR parser, AI tools, CSV analytics
│   ├── tests/                  # Node built-in test runner suites
│   └── utils/                  # logger.js, validators.js, csvUtils.js
├── supabase/                   # 001_initial_schema.sql, 002_seed_data.sql
└── docs/                       # API.md, SUPABASE_SETUP.md, TESTING.md, DEPLOYMENT.md
```

---

## Quick Start (Local Development)

1. **Database Setup:** Run `supabase/001_initial_schema.sql` (and optionally `supabase/002_seed_data.sql`) in your Supabase SQL Editor. See [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md).
2. **Backend (`server/`):**
   ```powershell
   cd server
   npm install
   # Configure server/.env (see server/.env.example)
   npm run verify:db
   npm run dev
   ```
3. **Frontend (`client/`):**
   ```powershell
   cd client
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173`, complete **Initial Super Admin Setup** on `/login`, and start managing branches, products, batches, OCR scans, alerts, and reports.

---

## Documentation Index

- [Supabase Setup Guide](docs/SUPABASE_SETUP.md)
- [REST API Reference](docs/API.md)
- [Testing & QA Guide](docs/TESTING.md)
- [Production Deployment Guide](docs/DEPLOYMENT.md)
