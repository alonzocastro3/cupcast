# CupCast — Deployment Guide

This guide covers production deployment of CupCast.  
Local development is unchanged — continue using `docker compose up`.

---

## Architecture

```
                 ┌──────────────────────────────┐
  Browser ──────►  Next.js frontend (Vercel /   │
                 │  self-hosted on port 3000)   │
                 │      API_URL ─────────────┐  │
                 └──────────────────────────────┘
                                            │ server-side fetch
                 ┌──────────────────────────▼──┐
                 │  FastAPI backend             │
                 │  (container, port 8000)      │
                 │  ENVIRONMENT=production      │
                 └──────┬──────────────┬────────┘
                        │              │
                 ┌──────▼──────┐ ┌─────▼──────┐
                 │ PostgreSQL  │ │   Redis     │
                 │ (managed)   │ │ (managed)   │
                 └─────────────┘ └────────────┘
                 ┌──────────────────────────────┐
                 │  Background worker (optional) │
                 │  (same backend image,         │
                 │   different CMD)              │
                 └──────────────────────────────┘
```

**Frontend** can be deployed to Vercel (zero-config) or as a container.  
**Backend** runs as a container. Managed PostgreSQL and Redis are strongly recommended over self-hosted.

---

## Environment variables

### Backend

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | **yes** | — | `postgresql+asyncpg://USER:PASS@HOST:5432/DB` |
| `REDIS_URL` | **yes** | — | `redis://:PASS@HOST:6379` |
| `CORS_ORIGINS` | **yes** | — | Comma-separated list, e.g. `https://cupcast.example.com` |
| `ALLOWED_HOSTS` | **yes** | — | Comma-separated list of your domain(s) |
| `ENVIRONMENT` | **yes** | `development` | Must be `production` in prod |
| `DEBUG` | no | `false` | Never set `true` in production |
| `LOG_LEVEL` | no | `INFO` | `DEBUG` / `INFO` / `WARNING` / `ERROR` |
| `DATABASE_POOL_SIZE` | no | `5` | Connections per worker process |
| `DATABASE_POOL_MAX_OVERFLOW` | no | `10` | Extra connections above pool size |
| `DATABASE_POOL_TIMEOUT` | no | `30` | Seconds to wait for a free connection |
| `DATABASE_POOL_RECYCLE` | no | `1800` | Recycle connections after 30 min |
| `REDIS_SOCKET_CONNECT_TIMEOUT` | no | `5` | Seconds |
| `REDIS_SOCKET_TIMEOUT` | no | `5` | Seconds |
| `FOOTBALL_API_KEY` | no | — | Required for live data ingestion |
| `FOOTBALL_TOURNAMENT_ID` | no | `WC` | Tournament code for football-data.org |
| `FOOTBALL_API_BASE_URL` | no | `https://api.football-data.org` | |
| `FOOTBALL_API_TIMEOUT` | no | `10.0` | Seconds |
| `FOOTBALL_API_MAX_RETRIES` | no | `3` | |
| `NEWS_API_KEY` | no | — | Required for live news feed |
| `NEWS_API_BASE_URL` | no | `https://newsapi.org` | |
| `NEWS_API_TIMEOUT` | no | `10.0` | Seconds |
| `NEWS_API_MAX_RETRIES` | no | `2` | |
| `NEWS_QUERY` | no | `FIFA World Cup 2026` | |
| `SYNC_INTERVAL_SECONDS` | no | `900` | Background worker cycle (15 min) |
| `SYNC_LOCK_KEY` | no | `20261001` | PostgreSQL advisory lock key |

**Production validation** — when `ENVIRONMENT=production` the API refuses to start if:
- `CORS_ORIGINS` contains `localhost` or `127.0.0.1`
- `ALLOWED_HOSTS` is `["*"]`
- `DEBUG` is `true`

### Frontend

| Variable | Set at | Notes |
|---|---|---|
| `API_URL` | runtime | Backend base URL used by **server components** (never exposed to browsers). Set in Vercel dashboard or container env. |
| `NEXT_PUBLIC_API_URL` | **build time** | Baked into the client bundle for client component calls. Must match your backend's public URL. |

> **Rule of thumb:** if you only have server-rendered pages (all pages are `force-dynamic`), only `API_URL` is required. If you add client-side fetching in the future, also set `NEXT_PUBLIC_API_URL`.

---

## Option A — Vercel (frontend) + container backend

This is the recommended path: Vercel handles the Next.js frontend; you run the backend on any container host (Fly.io, Railway, Render, GCP Cloud Run, AWS ECS, a plain VPS with Docker Compose).

### 1  Build and push the backend image

```bash
# Build
docker build -f backend/Dockerfile.prod -t your-registry/cupcast-backend:v1.0.0 backend/

# Push
docker push your-registry/cupcast-backend:v1.0.0
```

### 2  Run database migrations

Always apply migrations **before** rolling out a new backend image.  
Running them inside the existing pod/container avoids running them across multiple replicas simultaneously.

```bash
# Using the production image directly (recommended)
docker run --rm \
  -e DATABASE_URL="postgresql+asyncpg://USER:PASS@HOST:5432/cupcast" \
  your-registry/cupcast-backend:v1.0.0 \
  alembic upgrade head

# Or via Docker Compose (production compose file)
docker compose -f docker-compose.prod.yml run --rm migrate
```

Check the migration result:

```bash
docker run --rm \
  -e DATABASE_URL="..." \
  your-registry/cupcast-backend:v1.0.0 \
  alembic current
```

### 3  Deploy the backend container

Minimum required environment variables:

```bash
docker run -d \
  --name cupcast-backend \
  -p 8000:8000 \
  -e DATABASE_URL="postgresql+asyncpg://USER:PASS@HOST:5432/cupcast" \
  -e REDIS_URL="redis://:PASS@HOST:6379" \
  -e CORS_ORIGINS="https://cupcast.example.com" \
  -e ALLOWED_HOSTS="api.cupcast.example.com" \
  -e ENVIRONMENT="production" \
  your-registry/cupcast-backend:v1.0.0
```

### 4  Deploy to Vercel

```bash
cd frontend

# Install Vercel CLI if needed
npm install -g vercel

# Create the secret referenced in vercel.json
vercel secret add cupcast-api-url https://api.cupcast.example.com

# Deploy
vercel --prod
```

Set environment variables in the Vercel dashboard (Project → Settings → Environment Variables):

| Name | Value |
|------|-------|
| `API_URL` | `https://api.cupcast.example.com` |
| `NEXT_PUBLIC_API_URL` | `https://api.cupcast.example.com` |

---

## Option B — Self-hosted with Docker Compose

Use this for a single VPS / bare-metal deployment. Requires Docker and Docker Compose v2.

### 1  Prepare the server

```bash
# Copy the example and fill in all required values
cp .env.prod.example .env.prod
nano .env.prod       # set DATABASE_URL, REDIS_URL, CORS_ORIGINS, ALLOWED_HOSTS, API_URL, NEXT_PUBLIC_API_URL
```

### 2  Run migrations first

```bash
docker compose -f docker-compose.prod.yml run --rm migrate
```

### 3  Start all services

```bash
docker compose -f docker-compose.prod.yml up -d
```

### 4  Verify health

```bash
docker compose -f docker-compose.prod.yml ps
curl -f http://localhost:8000/health/live
curl -f http://localhost:8000/health/ready
```

---

## Database migrations

### Applying migrations (standard upgrade)

```bash
# Via the production image
docker run --rm -e DATABASE_URL="..." cupcast-backend:vX.Y.Z alembic upgrade head

# Check current state
docker run --rm -e DATABASE_URL="..." cupcast-backend:vX.Y.Z alembic current

# View pending migrations
docker run --rm -e DATABASE_URL="..." cupcast-backend:vX.Y.Z alembic history --verbose
```

### Migration safety rules

1. **Always migrate before deploying** a new image — never rely on automatic on-startup migration across multiple replicas.
2. Migrations are additive by convention: new columns have server defaults or are nullable so old code can run against the new schema during a rolling deploy.
3. Destructive changes (DROP COLUMN, rename) require a two-step deploy:
   - Deploy 1: add the new column / table, keep the old one.
   - Verify both old and new code work.
   - Deploy 2: drop the old column once all traffic uses the new code.

---

## Rollback

### Rolling back the application

```bash
# 1. Pull and re-tag the last known-good image
docker pull your-registry/cupcast-backend:v1.0.0

# 2. Stop the current container and start the old one
docker stop cupcast-backend
docker run -d --name cupcast-backend ... your-registry/cupcast-backend:v1.0.0

# Docker Compose variant
IMAGE_TAG=v1.0.0 docker compose -f docker-compose.prod.yml up -d backend worker
```

### Rolling back a database migration

Only do this if the new migration is causing active failures and the schema change is reversible.

```bash
# Roll back one step
docker run --rm -e DATABASE_URL="..." cupcast-backend:vX.Y.Z alembic downgrade -1

# Roll back to a specific revision (get the revision ID from `alembic history`)
docker run --rm -e DATABASE_URL="..." cupcast-backend:vX.Y.Z alembic downgrade 167ec731a9d1
```

> **Warning:** `downgrade` operations that drop columns or tables are irreversible data-loss events.  
> Always take a database snapshot before applying migrations in production.

---

## Smoke test checklist

Run these checks immediately after every deployment.

```bash
BASE=https://api.cupcast.example.com
FRONTEND=https://cupcast.example.com
```

### Backend

```bash
# 1. Liveness — must return {"status":"ok"}
curl -sf $BASE/health/live | jq .

# 2. Readiness — must return {"status":"ready"} (postgres + redis both ok)
curl -sf $BASE/health/ready | jq .

# 3. Security headers — must include x-content-type-options
curl -sI $BASE/health/live | grep -i "x-content-type\|x-frame\|referrer"

# 4. Request ID — every response must have X-Request-ID
curl -sI $BASE/health/live | grep -i "x-request-id"

# 5. CORS — must include your frontend origin
curl -sI -H "Origin: $FRONTEND" $BASE/health/live | grep -i "access-control"

# 6. Teams endpoint — must return paginated list (or empty items:[])
curl -sf "$BASE/api/v1/teams" | jq '{total, count: (.items | length)}'

# 7. Rate limit — POST more than 10 times to the same match endpoint;
#    the 11th must return 429
for i in $(seq 1 11); do
  code=$(curl -so /dev/null -w "%{http_code}" -X POST "$BASE/api/v1/matches/99999/predictions" \
    -H "Content-Type: application/json" \
    -d "{\"session_id\":\"smoke-$i\",\"predicted_outcome\":\"home_win\"}")
  echo "Request $i: $code"
done
```

### Frontend

```bash
# 8. Home page loads
curl -sf $FRONTEND | grep -q "CupCast" && echo "OK" || echo "FAIL"

# 9. Static assets (JS bundle) have correct content type
curl -sI "$FRONTEND/_next/static/chunks/main.js" | grep "content-type"

# 10. Security headers on frontend too
curl -sI $FRONTEND | grep -i "x-frame-options\|x-content-type"
```

---

## Troubleshooting

### Backend won't start — `ValueError: cors_origins contains non-production origins`

The `CORS_ORIGINS` env var contains `localhost`. Production mode rejects this. Set it to your actual frontend domain:
```bash
CORS_ORIGINS=https://cupcast.example.com
```

### Backend won't start — `ValueError: allowed_hosts must be set`

`ALLOWED_HOSTS` is still `*`. Set it to your domain(s):
```bash
ALLOWED_HOSTS=api.cupcast.example.com
```

### `GET /health/ready` returns 503

One or both dependencies are unhealthy. The response body shows which:
```json
{"status": "unavailable", "checks": {"postgres": "error", "redis": "ok"}}
```
Check that `DATABASE_URL` and `REDIS_URL` point to reachable hosts. Verify firewall/security-group rules.

### Frontend shows "Failed to load" / network errors in production

`API_URL` is not set or is pointing at `localhost`. In Vercel, check Project → Settings → Environment Variables. In Docker Compose, ensure `API_URL` is in the environment block for the frontend service.

### `alembic upgrade head` fails — "relation already exists"

The migration has already been applied (or was applied partially). Check current state:
```bash
docker run --rm -e DATABASE_URL="..." cupcast-backend:vX.Y.Z alembic current
```
If the revision is current, the error is a false alarm. If it's `None`, the revision tracking table may need re-stamping:
```bash
docker run --rm -e DATABASE_URL="..." cupcast-backend:vX.Y.Z alembic stamp head
```

### Worker health check failing — "checked_at too old"

The worker hasn't completed a sync cycle within `2 × SYNC_INTERVAL_SECONDS`. Possible causes:
- `FOOTBALL_API_KEY` is not set (worker skips external sync but still writes the health file — if even the health file is missing, the worker process itself has crashed).
- PostgreSQL advisory lock is stuck (unlikely; the lock auto-releases on connection close).

Check worker logs:
```bash
docker logs cupcast-worker --tail 50
```

### 429 Too Many Requests — unexpected rate limiting in tests

The in-memory rate limiter shares state within a process. In tests, call `limiter._storage.reset()` before and after each test that exercises the predictions endpoint (the conftest already does this globally).

### Image size is larger than expected

The `Dockerfile.prod` uses a multi-stage build. Ensure you are not accidentally mounting source code as a volume in production — that would override the immutable layer and could introduce dev files.

---

## Adding a new migration

```bash
cd backend

# 1. Modify the ORM model in app/models/
# 2. Generate the migration
alembic revision --autogenerate -m "describe the change"

# 3. Review the generated file in alembic/versions/
# 4. Apply locally
alembic upgrade head

# 5. Run tests to confirm nothing broke
pytest -q

# 6. Commit the migration file alongside the model change
```
