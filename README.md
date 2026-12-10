Mogg AI — AI-Powered Casino and Wagering Platform

Mogg AI is a technology project exploring an AI-powered casino and wagering platform built around creator-submitted games, AI-generated media, conventional game engines, programmable game logic, and cryptographic verification.

The platform explores an extensible architecture in which independent creators and developers can submit original casino games and interactive wagering experiences. These submissions may incorporate AI-generated images, animations, video, audio, conventional game assets, executable game logic, and configurable game rules.

The technical concepts explored include:

AI-generated casino games: Games incorporating creator-submitted synthetic media and generated visual outcomes.

Programmable game logic: Support for conventional coded games, dynamic game states, and hybrid AI-media/code-driven experiences.

Cryptographic verification: Hashing and version identification of submitted game packages, assets, and configurations.

Verifiable randomness: Exploring externally verifiable sources of randomness and their relationship to game execution.

Game validation: Technical inspection, testing, and verification of submitted games and their declared behaviour.

Creator-submitted content: A submission and review pipeline for independently developed games.

Community-driven discovery: Community participation, game rankings, curation, and promotion of submitted games.

Game hosting infrastructure: A platform architecture for executing and distributing games created using different development tools and engines.

Mogg AI explores the combination of artificial intelligence, user-generated game content, conventional software development, cryptographic techniques, and casino-style gaming within a unified platform architecture.

This repository documents the project's concepts, technical architecture, development, and implementation.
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
