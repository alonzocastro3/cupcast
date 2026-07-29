# CupCast — System Architecture

## Overview

CupCast is a five-service application orchestrated with Docker Compose. A Next.js frontend fetches data server-side from a FastAPI backend, which reads from PostgreSQL and writes to/reads from Redis. A separate background worker process keeps tournament data current by polling football-data.org on a configurable interval. All five containers share a single Docker network; no service is exposed except through the declared host ports.

---

## System Diagram

```mermaid
flowchart TD
    Browser["Browser"]
    Frontend["Next.js 15 App Router\nport 3000"]
    Backend["FastAPI + uvicorn\nport 8000"]
    PG["PostgreSQL 16\nport 5432"]
    Redis["Redis 7\nport 6379"]
    Worker["Background Worker\nasyncio loop"]
    FD["football-data.org\nv4 REST API"]
    NA["NewsAPI.org"]

    Browser -->|HTTP / browser fetch| Frontend
    Frontend -->|server-side fetch\nAPI_URL internal| Backend
    Backend -->|asyncpg / SQLAlchemy| PG
    Backend -->|cache-aside JSON| Redis
    Worker -->|pg_try_advisory_lock\nasyncpg| PG
    Worker -->|HTTP + exponential backoff| FD
    Backend -->|on-demand HTTP + cache| NA
```

---

## Component Descriptions

### 1. Frontend — Next.js 15 App Router

Runs as a Node.js process on port 3000. All data-driven pages use `force-dynamic` so they re-fetch on every request — no stale static builds during a live tournament (the static `/about` page is the one exception). Server components call the backend directly via `API_URL` (Docker-internal hostname); client components use `NEXT_PUBLIC_API_URL` (browser-accessible).

**Key pages:**

| Route | What it renders |
|-------|----------------|
| `/` | Hero, tournament stats, live/upcoming matches, model predictions, top teams |
| `/matches` | Paginated, filterable match list |
| `/matches/[id]` | Match detail: model prediction, probability bar, prediction form, community voting, team comparison |
| `/teams` | All teams grouped by group |
| `/teams/[id]` | Team stats, record, news sentiment, fixture list |
| `/forecast` | Monte Carlo tournament forecast table |
| `/about` | Methodology explanation with anchor links |

**Loading strategy:** each data-driven route has a `loading.tsx` file that renders a structural skeleton matching the page layout. Suspense boundaries and `loading.tsx` provide perceived-instant navigation.

### 2. Backend — FastAPI

Runs as a uvicorn ASGI server on port 8000. The application is async throughout — SQLAlchemy async sessions with asyncpg, Redis asyncio client, httpx for external HTTP calls.

Responsibilities:
- Serve all REST API endpoints under `/api/v1/`
- Compute model predictions on cache miss
- Aggregate community prediction statistics
- Proxy news + sentiment requests to NewsAPI (with caching)
- Serve the Monte Carlo simulation endpoint (computation delegated to a thread pool)

Docs (`/docs`, `/redoc`) are enabled in development and disabled in production.

### 3. PostgreSQL 16

The system of record for teams, matches, and user predictions. The schema is managed with Alembic migrations. Migrations are applied manually before each deployment — they are never run automatically at startup to avoid race conditions across replicas.

**Key tables:**

| Table | Purpose |
|-------|---------|
| `teams` | Team metadata: name, country code, group, FIFA ranking, Elo, stats |
| `matches` | Fixtures: kickoff time, status, stage, score, foreign keys to teams |
| `predictions` | Anonymous community predictions: match_id, session_id, outcome, optional score |

The `predictions` table has a `UNIQUE(match_id, session_id)` constraint enforced at the database level, which is the source of the 409 duplicate-prediction response.

### 4. Redis 7

Used exclusively as a cache. The `CacheService` wraps all Redis operations and catches every exception — a Redis outage degrades performance (cache misses hit PostgreSQL) but never surfaces as an API error.

See [Caching Strategy](#caching-strategy) below for TTLs and key patterns.

### 5. Background Worker

A separate container running the same Docker image as the backend but with `CMD python -m app.worker.main`. It runs an asyncio loop that wakes every `SYNC_INTERVAL_SECONDS` (default 900) and calls the IngestionService to upsert teams and fixtures from football-data.org.

See [Background Worker Design](#background-worker-design) below.

### 6. Prediction Engine

Lives in `backend/app/prediction_engine/`. Three modules:

- `features.py` — extracts and normalises six features from a `Team` ORM object
- `model.py` — computes strength scores, applies softmax, returns `PredictionResult`
- `explanations.py` — generates the human-readable explanation string

The `ModelPredictor` class is a thin wrapper over `predict()` designed so that swapping in a trained model does not change the API contract.

### 7. Simulation Engine

Lives in `backend/app/simulation/engine.py`. Runs N Monte Carlo simulations on a `ThreadPoolExecutor(max_workers=2)` to avoid blocking the async event loop. The prediction model is deterministic, so each team pair is evaluated once and the `PredictionResult` cached in a process-local dict shared across all N simulation iterations.

---

## Request Lifecycle

Walk-through of what happens when a user navigates to `/matches/5`:

1. **Browser** sends `GET /matches/5` to the Next.js frontend.
2. **Next.js** server component calls `api.matches.get(5)` and `api.matches.modelPrediction(5)` concurrently, using `API_URL` (Docker-internal).
3. **FastAPI** receives `GET /api/v1/matches/5`. The middleware stack processes the request in order (see [Middleware Stack](#middleware-stack)).
4. **MatchService** checks Redis for key `cupcast:matches:5`.
   - **Cache hit:** deserialise JSON and return immediately.
   - **Cache miss:** query PostgreSQL via `MatchRepository`, store result in Redis with TTL 120 s, return.
5. **ModelPredictionService** checks Redis for key `cupcast:matches:5:model-prediction`.
   - **Cache hit:** return cached `ModelPrediction`.
   - **Cache miss:** fetch home and away `Team` records, call `ModelPredictor.predict(home, away)`, build `ModelPrediction` response, store in Redis with TTL 300 s, return.
6. **FastAPI** returns both responses. The `X-Request-ID` header is echoed on every response.
7. **Next.js** renders the match detail page with the fetched data and streams HTML to the browser.
8. **Browser** hydrates the page. The `MatchInteractive` client component calls `GET /api/v1/matches/5/prediction-summary` directly from the browser for the community vote breakdown.

---

## Data Flow: Live Data Ingestion

```
football-data.org
      │
      │  HTTP GET /v4/competitions/WC/teams
      │  HTTP GET /v4/competitions/WC/matches
      ▼
Background Worker (every 15 min)
      │
      │  pg_try_advisory_lock(20261001)
      │  IngestionService.sync_all()
      │    ├─ upsert teams   (insert or update on external_id)
      │    └─ upsert matches (insert or update on external_id)
      ▼
PostgreSQL (teams + matches tables)
      │
      │  cache TTL expires / cache invalidated
      ▼
Redis (stale entries evicted)
      │
      │  next API request → cache miss → fresh DB read
      ▼
Frontend (updated data on next page load)
```

---

## Caching Strategy

CupCast uses the **cache-aside** pattern. On every read:

1. Check Redis for the key.
2. On hit: deserialise and return.
3. On miss: query PostgreSQL, serialise to JSON, store in Redis with TTL, return.

Write operations (prediction submit) immediately invalidate the prediction-summary cache key so the next read reflects the new vote count.

**TTLs:**

| Data | Cache key pattern | TTL |
|------|-------------------|-----|
| Team list | `cupcast:teams:list:{limit}:{offset}` | 10 min |
| Single team | `cupcast:teams:{id}` | 10 min |
| Match list | `cupcast:matches:list:{limit}:{offset}:{status}:{stage}:{team_id}` | 2 min |
| Single match | `cupcast:matches:{id}` | 2 min |
| Model prediction | `cupcast:matches:{id}:model-prediction` | 5 min |
| Prediction summary | `cupcast:matches:{id}:prediction-summary` | 30 s |
| News | `cupcast:news:{sha256(query)[:8]}` | 10 min |
| Sentiment (all teams) | `cupcast:sentiment:all` | 5 min |
| Sentiment (single team) | `cupcast:sentiment:team:{CODE}` | 5 min |
| Tournament simulation | `cupcast:simulation:tournament:{n}:{seed}` | 5 min |

**Graceful degradation:** `CacheService` wraps every Redis operation in a bare `except Exception` block. Errors are logged at `WARNING` level and the method returns `None` (get) or silently no-ops (set/delete). The API continues serving from PostgreSQL without surfacing the Redis failure.

---

## Background Worker Design

### Tick loop

```
run_forever()
  └─ loop every SYNC_INTERVAL_SECONDS:
       1. pg_try_advisory_lock(lock_key)       ← skips if another worker holds it
       2. FootballDataOrgProvider.fetch_teams() ← HTTP with retry + backoff
       3. FootballDataOrgProvider.fetch_fixtures()
       4. IngestionService.sync_all()           ← upsert in a single transaction
       5. Release advisory lock (connection close)
       6. write_health(/tmp/worker_health.json)
       7. sleep in 1-second ticks (responsive to stop())
```

### Advisory lock

The worker acquires `pg_try_advisory_lock(20261001)` at the start of each cycle. If a second worker replica attempts to sync while the first is active, it skips the cycle and logs a message. The lock is a session-level lock and is automatically released when the database connection closes — there is no manual unlock and no deadlock risk from crashes.

### Health file

After each cycle the worker writes `/tmp/worker_health.json`:

```json
{
  "checked_at": 1752847213.4,
  "duration_s": 13.1,
  "inserted": 2,
  "updated": 14,
  "skipped": 80,
  "failed": 0,
  "consecutive_failures": 0,
  "skipped_no_key": false,
  "skipped_locked": false
}
```

Docker polls this file every 60 s. The container is considered healthy if `checked_at` is within `2 × SYNC_INTERVAL_SECONDS` of the current time.

### Graceful shutdown

The worker installs `SIGTERM` and `SIGINT` handlers that call `scheduler.stop()`. The sleep loop checks the flag every 1 second, so the process exits within 1 second of receiving the signal. `docker compose stop` sends `SIGTERM`, guaranteeing clean shutdown.

---

## Middleware Stack

FastAPI `add_middleware` applies in reverse registration order. The stack from outermost to innermost:

| Order | Middleware | Purpose |
|-------|-----------|---------|
| 1 (outermost) | `SecurityHeadersMiddleware` | Adds security headers to every response; last-resort exception barrier (returns JSON 500 instead of bare ASGI error) |
| 2 | `TrustedHostMiddleware` | Rejects requests with unexpected `Host` headers; enabled when `ALLOWED_HOSTS` is not `["*"]` |
| 3 | `RequestIDMiddleware` | Assigns a UUID4 `X-Request-ID`; honours an incoming header value and echoes it back |
| 4 | `RequestLoggingMiddleware` | Logs method, path, status code, and wall-clock duration for every request |
| 5 | `CORSMiddleware` | Handles CORS preflight; enforces `CORS_ORIGINS` allow-list |
| 6 (innermost) | `SlowAPIMiddleware` | Rate-limits `POST /api/v1/matches/{id}/predictions` to 10 req/min/IP; returns 429 with `Retry-After: 60` |
| 7 | Route handler | |

---

## Security Layers

| Layer | Mechanism |
|-------|----------|
| Transport | TLS required in production; HSTS (`max-age=31536000; includeSubDomains`) set automatically when `ENVIRONMENT=production` |
| Host validation | `TrustedHostMiddleware` rejects unknown `Host` headers |
| CORS | Strict allow-list via `CORS_ORIGINS`; `localhost` rejected in production at startup |
| Security headers | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection: 0`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` |
| Rate limiting | POST predictions: 10 req/min/IP via slowapi |
| Error safety | Stack traces never exposed; `{"detail": "Internal server error"}` returned in production |
| Request tracing | Every response carries `X-Request-ID` for log correlation |
| API docs | `/docs` and `/redoc` disabled when `ENVIRONMENT=production` |
| Startup validation | FastAPI refuses to start in production if `CORS_ORIGINS` contains `localhost`, `ALLOWED_HOSTS` is `["*"]`, or `DEBUG` is `true` |

---

## Scalability

### What scales horizontally

**Backend replicas:** multiple uvicorn instances behind a load balancer work correctly because all state is in PostgreSQL and Redis (no in-process state). Each replica maintains its own Redis connection pool pointing at the shared Redis instance.

**Worker replicas:** multiple worker containers can run simultaneously without data corruption. Each acquires `pg_try_advisory_lock` before syncing; only one will proceed per cycle — the others skip and log.

### What does not scale horizontally (as currently architected)

**Redis:** a single Redis instance. Under high load, Redis can become a latency bottleneck. Mitigation paths: Redis Cluster, read replicas, or promoting popular keys to an in-process LRU.

**PostgreSQL:** a single primary instance. Read load can be distributed to read replicas by introducing a connection routing layer. Write load (predictions) is bounded by the rate limiter (10 req/min/IP).

**Monte Carlo simulation:** the simulation endpoint runs on a `ThreadPoolExecutor(max_workers=2)`. Concurrent simulation requests beyond two will queue. The 5-minute cache means this is only a concern for the first uncached request per seed/n combination.

---

## Failure Modes

| Failure | Impact | Behaviour |
|---------|--------|-----------|
| **Redis is down** | Cache misses; increased PostgreSQL load | `CacheService` catches all exceptions; API continues serving from PostgreSQL. No user-facing error. |
| **PostgreSQL is down** | All read/write endpoints fail | `/health/ready` returns 503; orchestrators stop routing traffic. API returns 500 for data requests. |
| **football-data.org is unavailable** | No new match/team data | Worker logs error, increments `consecutive_failures`, writes health file, and waits for next cycle. Existing database data continues to serve requests. |
| **NewsAPI is unavailable** | News and sentiment endpoints fail gracefully | Sentiment endpoints return an empty result or a 503; the rest of the API is unaffected. |
| **Worker crashes** | Data stops updating | Docker restarts the worker. The health file age check detects the crash within `2 × SYNC_INTERVAL_SECONDS`. |
| **Backend OOM / crash** | API unavailable | Docker restarts the container (`restart: unless-stopped`). Load balancers should route around unhealthy replicas using `/health/ready`. |

---

## Design Tradeoffs

- **Rule-based model vs. trained ML** — a transparent, explainable formula was chosen over a trained model so every prediction ships with a human-readable rationale and no training data or model-serving infrastructure is required.
- **Redis caching vs. in-process cache** — a shared Redis instance lets cached data stay consistent across backend replicas, which an in-process (per-instance) cache cannot do.
- **FastAPI + Next.js vs. alternatives** — both are async-first, have strong typing support (Pydantic / TypeScript), and are well suited to a server-rendered frontend backed by a separate API service.
- **Separate worker process vs. FastAPI BackgroundTasks** — FastAPI's `BackgroundTasks` runs in the same process as request handlers, meaning a long-running sync could delay responses. A separate process with its own DB connection pool and advisory lock is operationally cleaner and easier to scale independently.
- **`force-dynamic` on all pages vs. ISR** — chosen for correctness during a live tournament where match statuses change frequently. The trade-off is higher origin load; acceptable at current scale.
