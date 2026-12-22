#!/usr/bin/env bash
set -euo pipefail

# HisaabFlow Zero-Drama Production Deploy Script (Hostinger VPS / Linux)
# Supports both Docker Compose (DEPLOY_MODE=docker) and PM2 (DEPLOY_MODE=pm2)

DEPLOY_MODE="${DEPLOY_MODE:-pm2}"
APP_NAME="${APP_NAME:-hisaabflow}"

echo "==> [1/5] Pulling latest code..."
git pull --ff-only

if [ "$DEPLOY_MODE" = "docker" ]; then
  echo "==> [2/5] Building & restarting Docker Compose stack..."
  docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
  echo "==> [3/5] Applying Prisma migrations inside container..."
  docker compose --env-file .env.production -f docker-compose.prod.yml exec -T app npx prisma migrate deploy
  echo "==> Deployment complete (Docker mode)!"
  exit 0
fi

echo "==> [2/5] Installing production dependencies..."
npm ci

echo "==> [3/5] Generating Prisma client & applying migrations..."
npx prisma generate
npx prisma migrate deploy

echo "==> [4/5] Building Next.js production bundle..."
npm run build

echo "==> [5/5] Restarting PM2 process ($APP_NAME)..."
if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  pm2 reload "$APP_NAME" --update-env
else
  pm2 start npm --name "$APP_NAME" -- run start
  pm2 save
fi

echo "==> HisaabFlow deployed cleanly!"
