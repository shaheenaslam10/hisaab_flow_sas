# Deployment & Android Packaging Runbook — HisaabFlow

Step-by-step guide to run HisaabFlow locally, deploy the multi-tenant Next.js SaaS backend, configure AI & photo storage, and build the Capacitor Android APK/AAB.

---

## 1. Local MySQL Setup, Migration & Seed

On the converted Windows workstation, run `powershell -ExecutionPolicy Bypass -File scripts/start-local-mysql.ps1` after reboot, then `npm run dev`. The existing database already contains the migrated records. Skip the fresh setup below.

1. Update `.env` with your MySQL connection string:
   ```env
   DATABASE_URL="mysql://mysql:YOUR_PASSWORD@localhost:3306/hisaabflow"
   ```
2. Run initial migration and generate Prisma 7 client:
   ```powershell
   npx prisma migrate deploy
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
   Demo login password for all seeded accounts is `password123` (e.g., `owner@hisaabflow.local` for a demo client, `father@hisaabflow.local` for Primary Owner, `rafiq@hisaabflow.local` for Contributor).

---

## 2. Production SaaS Deployment (Node Server — Vercel, Railway, Render, or VPS)

> **Important:** Do **NOT** enable `output: "export"` in `next.config.ts`. HisaabFlow's `/api/v1/*` routes and MySQL ledger require a Node.js server runtime.

1. Provision a managed MySQL database and set `DATABASE_URL`.
2. Configure production environment variables:
   - `DATABASE_URL` — MySQL connection string (SSL enabled for cloud DBs).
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

### Option A — Hostinger VPS (Optional: Docker Compose + Persistent `./data`)
1. SSH into your Hostinger KVM VPS (Ubuntu 24.04) with Docker & Docker Compose installed.
2. Clone the repository and copy `.env.production.example` to `.env.production` (fill strong `MYSQL_PASSWORD`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CRON_SECRET`):
   ```bash
   git clone <YOUR_REPO_URL> hisaabflow && cd hisaabflow
   cp .env.production.example .env.production
   nano .env.production
   ```
3. Boot MySQL + standalone Next.js app (mounts `./data` persistently for `/api/v1/media` uploads & Android APKs):
   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
   docker compose --env-file .env.production -f docker-compose.prod.yml exec app npx prisma migrate deploy
   docker compose --env-file .env.production -f docker-compose.prod.yml exec app npm run db:seed:prod
   ```
4. Point Nginx / Caddy reverse proxy on your domain (`https://app.yourdomain.com`) to `http://127.0.0.1:3000` with HTTPS (Let's Encrypt) and `client_max_body_size 160M;` (so Super Admins can upload up to 150MB Android APKs in `/admin`).
5. Future updates: `DEPLOY_MODE=docker bash scripts/deploy.sh` (or `DEPLOY_MODE=pm2 bash scripts/deploy.sh` if using Node 22 + PM2 directly).

### Option B — Hostinger Managed Node.js Hosting (hPanel)
1. Create an empty MySQL database and user in hPanel for hisab.creamcloud.org. Use the exact prefixed names and host shown there.
2. Use Hostinger managed Next.js, Node 22 and npm with dev dependencies. Configure `DATABASE_URL=mysql://USER:PASSWORD@127.0.0.1:3306/DATABASE` with encoded credentials, `LOCAL_DATA_DIR=/home/u795583535/hisaabflow-data`, `STORAGE_DRIVER=local` and a random `CRON_SECRET` in hPanel.
3. From a private server directory with the source, dependencies and DATABASE_URL, run `npx prisma generate` and `npx prisma migrate deploy` before deploying schema changes. Only on a fresh database supply ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD to `npm run db:seed:prod`. The seed provisions a platform administrator without creating a client account. Repeating the seed preserves the platform password. Use at least 14 characters. Sign in at /admin/login and use /register for a separate client identity. Never use the demo seed here.
4. Deploy the source archive with build script `build:hostinger` (Webpack). Check HTTPS login and templates after each release. The archive excludes local credentials, uploads and database contents.

#### Safe Hostinger Staging Safeguard (Next.js Dynamic `[id]` / `[token]` Routes)
> **Windows PowerShell Pitfall:** Never stage files with `Copy-Item -Path` or `Test-Path -Path` — PowerShell interprets square brackets in Next.js dynamic routes (`[id]`, `[token]`, `[unitId]`, `[filename]`) as wildcard character classes and **silently skips every dynamic API route**, causing live `404` errors on `/api/v1/workspaces/[id]/*`.

Always stage Hostinger uploads using **`git archive`** (recommended, immune to shell wildcard expansion and automatically excludes untracked `.env`, `/data/`, and local caches) OR PowerShell's **`-LiteralPath`**:

```powershell
# Recommended: pack only clean tracked files via git archive --output (avoids PowerShell 5.1 binary pipe corruption)
$stage = Join-Path $env:TEMP "hisaabflow-hostinger-stage"
$tarFile = Join-Path $env:TEMP "hisaabflow-hostinger.tar"
if (Test-Path -LiteralPath $stage) { Remove-Item -Recurse -Force -LiteralPath $stage }
if (Test-Path -LiteralPath $tarFile) { Remove-Item -Force -LiteralPath $tarFile }
New-Item -ItemType Directory -Path $stage | Out-Null
git archive --format=tar --output=$tarFile HEAD `
  ":!android" ":!capacitor-web" ":!.agent" ":!.agents" ":!.cursor" ":!.claude" ":!.windsurf"
tar -xf $tarFile -C $stage
Remove-Item -Force -LiteralPath $tarFile

# Sanity check: verify dynamic [id] routes are present before uploading
if (-not (Test-Path -LiteralPath (Join-Path $stage "src\app\api\v1\workspaces\[id]\parties\route.ts"))) {
  throw "Dynamic [id] routes missing from staging folder — aborting deploy!"
}

hostinger up $stage --domain hisab.creamcloud.org --source upload --type nodejs --app-type next --node-version 22 --build-script build:hostinger --yes --no-input
Remove-Item -Recurse -Force -LiteralPath $stage
```

*(If copying individual files in PowerShell instead of `git archive`, always pass **`-LiteralPath`** to both `Test-Path` and `Copy-Item`.)*

### Hosting & Distributing Your Signed Android APK
- After building `app-release.apk` in Android Studio, sign in to `/admin/login` as Super Admin -> **Android APK Release** card -> enter version (e.g. `1.0.0`) & release notes -> upload the `.apk`.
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

## Publishing direct Android updates

1. Preserve com.hisaabflow.app, the production HTTPS origin and the release signing key. Increase both versionCode and versionName in android/app/build.gradle. Use three numeric components for versionName. Version 1.0.2 has code 3.
2. Sync Capacitor with the production URL, build the release APK, sign it with the existing key, then check the certificate against the last release with apksigner verify --print-certs. Never publish the unsigned build or any key files.
3. In the browser platform console at /admin, upload the signed APK with its exact versionName and notes. The console publishes hisaabflow-latest.apk and latest.json together under LOCAL_DATA_DIR/releases. Replacing only the APK bypasses the metadata update.
4. Check /api/v1/downloads/android-apk/meta and compare the public /api/v1/downloads/android-apk file hash against the signed artifact. Test on an older device before announcing the release. The updater rejects a mismatched package, signing identity, version name, size or non-increasing version code.
5. Check the mobile acceptance guide. The native updater is for direct distribution. Review and remove the direct installation permission and flow from any future Play Store build before submission.
