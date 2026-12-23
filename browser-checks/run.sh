#!/bin/bash
# Usage:  MONGODB_URI=<a THROWAWAY database> ./run.sh journey.mjs    (also: audit.mjs, home-screenshots.mjs, hero-3d.mjs)
# Builds nothing: run "npm run build" at the project root first. Starts the real server in production mode on port 5100.
set -e
[ -n "$MONGODB_URI" ] || { echo "Set MONGODB_URI to a scratch database (this seeds fake members into it)."; exit 1; }
cd "$(dirname "$0")/../backend"
export NODE_ENV=production PRODUCTION_REHEARSAL=true PORT=5100 JWT_SECRET=$(openssl rand -hex 32) PUBLIC_SITE_URL=http://127.0.0.1:5100 CLIENT_URL=http://127.0.0.1:5100 \
  ADMIN_EMAIL=owner@saintpets.test ADMIN_PASSWORD='a-long-test-password-1' STORAGE_DRIVER=database ASSISTANCE_RATE_LIMIT=1000
npm run seed >/dev/null
node ../browser-checks/seed-data.cjs
node server.js > ../browser-checks/server.log 2>&1 & SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT
for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:5100/api/health/ready && break; sleep 0.5; done
cd ../browser-checks && node "$@"
