# MOGG AI — Crowdsourced Original Game Arcade

MOGG AI is a crowdsourced, free-to-play entertainment platform where creators submit absurd, original **AI-Generated Media**, **Coded Phaser 3**, and **Hybrid** browser games, the community plays demos and votes in **The Waiting Room**, and a curated selection earns one of the limited **Main Platform** slots.

> **Compliance Notice**: MOGG AI is strictly a free-to-play entertainment platform. Reputation scores, badges, and Arcade Points are non-purchasable, non-transferable, and carry zero monetary value or prize redemption.

---

## Tech Stack

- **Framework**: Next.js 15 (App Router) + TypeScript
- **Styling**: Tailwind CSS (Dark Cosmic-Arcade Design System)
- **Database, Auth & Realtime**: Supabase (PostgreSQL + Row-Level Security + Supabase Auth + Realtime)
- **Media & Game Package Storage**: Cloudflare R2 (S3-compatible presigned `PUT`/`GET`)
- **Controlled Game Runtime**: Isolated browser sandbox (`<iframe sandbox="allow-scripts">` + strict CSP + `MoggSDK` `postMessage` bridge + Phaser 3)
- **Testing**: Vitest (unit/service) + Playwright (E2E)

---

## Quick Setup Guide (Phase 1 Foundation)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure `.env.local`

Copy `.env.example` to `.env.local` and supply your hosted **Supabase** and **Cloudflare R2** credentials:

```bash
cp .env.example .env.local
```

Required environment variables:
- `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` in local development
- `NEXT_PUBLIC_SUPABASE_URL` — Hosted Supabase Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase `anon` public key
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase `service_role` secret key (server-only)
- `R2_ACCOUNT_ID` — Cloudflare Account ID
- `R2_ACCESS_KEY_ID` — Cloudflare R2 S3 API Access Key ID
- `R2_SECRET_ACCESS_KEY` — Cloudflare R2 S3 API Secret Access Key
- `R2_BUCKET_NAME` — R2 bucket name (e.g., `mogg-ai-assets`)
- `NEXT_PUBLIC_R2_PUBLIC_BASE_URL` — Public R2 domain / `r2.dev` URL mapped to your bucket (used to serve public thumbnails and preview videos)

### 3. Apply Supabase Database Migrations

All numbered migrations live in `supabase/migrations/0001_*.sql` through `0008_*.sql`. For convenience, a single combined bootstrap script is pre-generated at `supabase/full_schema_bootstrap.sql`.

1. Open your **Supabase Dashboard → SQL Editor → New Query**.
2. Paste the contents of `supabase/full_schema_bootstrap.sql` and click **Run**.
3. In **Supabase Dashboard → Authentication → URL Configuration**, add `http://localhost:3000/auth/callback` to **Redirect URLs**.
4. *(Optional — Bootstrap Admin Account)*: After registering your user account via `/register`, promote yourself to `admin` in the SQL Editor:
   ```sql
   UPDATE public.users SET role = 'admin' WHERE username = 'your_username';
   ```

### 4. Configure Cloudflare R2 Bucket CORS

To allow direct browser uploads using presigned URLs from `/api/storage/presign`, add the following CORS policy in **Cloudflare Dashboard → R2 → Your Bucket → Settings → CORS Policy**:

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type", "Content-Length"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

### 5. Run & Verify

```bash
# Start local development server
npm run dev

# Run TypeScript check
npm run typecheck

# Run unit & schema integrity tests
npm test

# Verify production build
npm run build
```

Visit `http://localhost:3000/api/health` at any time to confirm that Supabase and Cloudflare R2 environment variables are detected.
