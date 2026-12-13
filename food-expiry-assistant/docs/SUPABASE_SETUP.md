# Supabase Setup Guide (Phase 2)

Follow these steps once to connect your project to Supabase PostgreSQL:

## 1. Create a Supabase Project

1. Go to [https://supabase.com](https://supabase.com) and sign in.
2. Click **New Project**, choose your organization, name it `food-expiry-assistant`, set a strong database password, and select a region close to you (e.g. `ap-south-1` Mumbai).
3. Wait ~1–2 minutes for PostgreSQL provisioning to finish.

## 2. Run the Schema & Seed Scripts

1. In the Supabase dashboard, open **SQL Editor** in the left sidebar.
2. Click **New query**, paste the contents of `supabase/001_initial_schema.sql`, and click **Run**.
   - This creates all 9 relational tables (`stores`, `profiles`, `products`, `product_batches`, `expiry_rules`, `expiry_alerts`, `stock_movements`, `wastage_records`, `activity_logs`), indexes, triggers, and Row Level Security (RLS) policies.
3. Open another **New query**, paste the contents of `supabase/002_seed_data.sql`, and click **Run**.
   - This populates 3 retail branches, default expiry threshold rules, 8 sample products, and 11 staggered batches.

## 3. Configure Backend Environment Variables

1. In Supabase, go to **Project Settings → API**.
2. Copy:
   - **Project URL** (`SUPABASE_URL`)
   - **anon / public key** (`SUPABASE_ANON_KEY`)
   - **service_role key** (`SUPABASE_SERVICE_ROLE_KEY`) — **keep this strictly in `server/.env`, NEVER in `client/`**.
3. Open `server/.env` and add:

```env
PORT=5000
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:5173

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

## 4. Verify the Connection

Run the verification script or call the health endpoint:

```bash
cd server
npm run verify:db
```

Or start the backend and visit `http://localhost:5000/api/health/db`.
