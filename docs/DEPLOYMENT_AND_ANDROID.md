# Deployment & Android Packaging Runbook — HisaabFlow

Step-by-step guide to run HisaabFlow locally, deploy the multi-tenant Next.js SaaS backend, configure AI & photo storage, and build the Capacitor Android APK/AAB.

---

## 1. Local PostgreSQL Setup, Migration & Seed

1. Update `.env` with your PostgreSQL connection string:
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/hisaabflow?schema=public"
   ```
2. Run initial migration and generate Prisma 7 client:
   ```powershell
   npx prisma migrate dev --name init_hisaabflow
   npx prisma generate
   ```
3. Seed the demo `Al-Madina Furniture & Family` tenant (all 4 workspaces, wallets, units, agreements, schedules, assets & 5 industry templates):
   ```powershell
   npx prisma db seed
   ```
4. Start the app:
   ```powershell
   npm run dev
   ```
   Demo login password for all seeded accounts is `password123` (e.g., `owner@hisaabflow.local` for Super Admin, `father@hisaabflow.local` for Primary Owner, `rafiq@hisaabflow.local` for Contributor).

---

## 2. Production SaaS Deployment (Node Server — Vercel, Railway, Render, or VPS)

> **Important:** Do **NOT** enable `output: "export"` in `next.config.ts`. HisaabFlow's `/api/v1/*` routes and PostgreSQL ledger require a Node.js server runtime.

1. Provision a managed PostgreSQL database (Neon, Supabase, Railway, or RDS) and set `DATABASE_URL`.
2. Configure production environment variables:
   - `DATABASE_URL` — PostgreSQL connection string (SSL enabled for cloud DBs).
   - `NODE_ENV=production` — enables `Secure` cookies on `hf_session`.
   - `GEMINI_API_KEY` *(optional)* — enables live Gemini 2.5 Flash voice/photo receipt extraction in `+ Quick Add`. Without this key (or when a tenant exceeds its monthly AI quota), HisaabFlow automatically falls back to the zero-cost local Roman-Urdu/English parser.
3. **Photo Storage (`src/lib/storage.ts`):**
   - Out-of-the-box (`STORAGE_DRIVER=local`), compressed WebP uploads (`<400KB`) save to `public/uploads/[workspaceId]/[uuid].webp`.
   - For multi-instance or serverless cloud hosts, set the Cloudflare R2 / AWS S3 environment variables:
     ```env
     STORAGE_DRIVER="s3"
     S3_ENDPOINT="https://<ACCOUNT_ID>.r2.cloudflarestorage.com"
     S3_REGION="auto"
     S3_BUCKET="hisaabflow-media"
     S3_ACCESS_KEY_ID="your-access-key"
     S3_SECRET_ACCESS_KEY="your-secret-key"
     S3_PUBLIC_BASE_URL="https://media.yourdomain.com"
     ```
     `/admin` displays the active storage mode (`Cloud S3 / R2` vs `Local Disk`).
4. **Automated Daily Morning Digest Cron (`POST /api/v1/cron/daily-digest`):**
   - Set `CRON_SECRET` to a strong random token and optionally `DIGEST_WEBHOOK_URL` (e.g., WhatsApp Business API bridge, n8n, or Slack/Telegram webhook).
   - Schedule a daily morning cron job (e.g., 8:00 AM PKT) sending `POST /api/v1/cron/daily-digest` with header `Authorization: Bearer <CRON_SECRET>`.
5. Run database migrations & start production build:
   ```bash
   npx prisma migrate deploy
   npm run build
   npm run start
   ```

---

## 2B. Deploying on Hostinger (Managed Node.js OR Hostinger VPS)

### Option A — Hostinger VPS (Recommended: Docker Compose + Persistent `./data`)
1. SSH into your Hostinger KVM VPS (Ubuntu 24.04) with Docker & Docker Compose installed.
2. Clone the repository and copy `.env.production.example` to `.env.production` (fill strong `POSTGRES_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CRON_SECRET`):
   ```bash
   git clone <YOUR_REPO_URL> hisaabflow && cd hisaabflow
   cp .env.production.example .env.production
   nano .env.production
   ```
3. Boot PostgreSQL + standalone Next.js app (mounts `./data` persistently for `/api/v1/media` uploads & Android APKs):
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   docker compose -f docker-compose.prod.yml exec app npx prisma migrate deploy
   docker compose -f docker-compose.prod.yml exec app npm run db:seed:prod
   ```
4. Point Nginx / Caddy reverse proxy on your domain (`https://app.yourdomain.com`) to `http://127.0.0.1:3000` with HTTPS (Let's Encrypt) and `client_max_body_size 160M;` (so Super Admins can upload up to 150MB Android APKs in `/admin`).
5. Future updates: `DEPLOY_MODE=docker bash scripts/deploy.sh` (or `DEPLOY_MODE=pm2 bash scripts/deploy.sh` if using Node 22 + PM2 directly).

### Option B — Hostinger Managed Node.js Hosting (hPanel)
1. Provision a PostgreSQL database (Neon/Supabase/Hostinger DB) and set `DATABASE_URL`, `NODE_ENV=production`, `LOCAL_DATA_DIR=/home/<user>/hisaabflow-data` (outside the release folder so uploads & APKs survive redeploys), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` in hPanel Environment Variables.
2. Set Build Command: `npx prisma generate && npm run build`
3. Set Start Command: `npm run start:prod` (automatically runs `npx prisma migrate deploy && next start`).
4. Run `npm run db:seed:prod` once via SSH/Terminal to create the 5 global Industry Templates + your Super Admin account (never seeds demo `password123` accounts).

### Hosting & Distributing Your Signed Android APK
- After building `app-release.apk` in Android Studio, sign in to `/admin` as Super Admin -> **Android APK Release** card -> enter version (e.g. `1.0.0`) & release notes -> upload the `.apk`.
- Share `https://app.yourdomain.com/download` with shop staff, family members, and workers for 1-tap APK download & install!

---

## 3. Packaging the Android App (Capacitor + Android Studio)

HisaabFlow uses Capacitor's **Remote Hosted Server** mode (`capacitor.config.ts`) so the Android app connects cleanly to your hosted HTTPS backend while preserving offline queueing (`localStorage`) and native WebView camera uploads.

1. Install Android platform once (requires Android Studio + JDK 17+):
   ```powershell
   npx cap add android
   ```
2. Point Capacitor to your deployed HTTPS server URL and sync:
   ```powershell
   # Development (Android Emulator talking to local Next.js on port 3000):
   $env:CAPACITOR_SERVER_URL="http://10.0.2.2:3000"; npm run cap:sync

   # Production Release APK / Play Store AAB:
   $env:CAPACITOR_SERVER_URL="https://app.yourdomain.com"; npm run cap:sync
   ```
3. Open in Android Studio to sign and build:
   ```powershell
   npm run cap:open
   ```
4. Inside Android Studio:
   - Verify Camera & Internet permissions in `android/app/src/main/AndroidManifest.xml`.
   - Run **Build -> Generate Signed Bundle / APK** to produce your `.apk` (direct install) or `.aab` (Google Play).
   - If the device loses internet on cold launch, Capacitor displays the Tactile Neo-Bento retry screen in `capacitor-web/index.html`. Once loaded, offline entries queue automatically and sync on reconnect without duplicates (`clientRequestId`).

---

## 4. Verification Commands

```powershell
npx prisma validate
npx tsx scripts/smoke-check.ts
npm run lint
npm run build
```
