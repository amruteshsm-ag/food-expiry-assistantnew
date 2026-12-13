# Deployment Guide

This guide covers deploying **Food Expiry Assistant** securely to production.

---

## 1. Supabase Production Checklist

1. Ensure [supabase/001_initial_schema.sql](file:///c:/Users/amrut/OneDrive/Desktop/Miniproject/food-expiry-assistant/supabase/001_initial_schema.sql) has been executed in your Supabase project.
2. Confirm **Row Level Security (RLS)** is enabled on all 9 tables (`stores`, `profiles`, `products`, `product_batches`, `expiry_rules`, `expiry_alerts`, `stock_movements`, `wastage_records`, `activity_logs`).
3. Confirm the `product-labels` Storage bucket remains **private** (`public: false`); the backend issues short-lived signed URLs.

---

## 2. Option A: Separate Backend (Render / Railway) + Frontend (Vercel / Netlify)

### Backend (`server/`)
- **Root Directory:** `server`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Required Environment Variables:**
  - `PORT=5000` (or platform-injected `PORT`)
  - `NODE_ENV=production`
  - `CLIENT_ORIGIN=https://your-frontend-domain.vercel.app` (supports comma-separated origins)
  - `SUPABASE_URL=...`
  - `SUPABASE_ANON_KEY=...`
  - `SUPABASE_SERVICE_ROLE_KEY=...` *(backend secret only)*
  - `LLM_API_KEY=...` *(optional; backend secret only)*
  - `LLM_BASE_URL=https://api.openai.com/v1`
  - `LLM_MODEL=gpt-4o-mini`

### Frontend (`client/`)
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Environment Variable:**
  - `VITE_API_BASE_URL=https://your-backend-domain.onrender.com/api`
- `client/vercel.json` is already included to rewrite SPA routes to `/index.html`.

---

## 3. Option B: Single Full-Stack Node Server

You can build the frontend and let Express serve both `/api/*` and the compiled SPA:

```powershell
cd client
npm run build

cd ../server
# Set SERVE_CLIENT=true and NODE_ENV=production in server/.env
npm start
```

---

## 4. Security Verification Before Go-Live

- Verify `server/.env` and `client/.env` are never committed to Git (`.gitignore` excludes `.env`).
- Confirm `NODE_ENV=production` is set so stack traces are omitted from error responses and `Strict-Transport-Security` is enabled.
- Verify `npm test` and `npm run test:smoke` pass against your deployed backend URL (`SMOKE_BASE_URL=https://... npm run test:smoke`).
