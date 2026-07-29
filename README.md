# CupCast

[![Backend CI](https://github.com/alonzocastro3/cupcast/actions/workflows/backend.yml/badge.svg)](https://github.com/alonzocastro3/cupcast/actions/workflows/backend.yml)
[![Frontend CI](https://github.com/alonzocastro3/cupcast/actions/workflows/frontend.yml/badge.svg)](https://github.com/alonzocastro3/cupcast/actions/workflows/frontend.yml)

CupCast is a World Cup 2026 prediction dashboard that combines a deterministic, explainable scoring model with community voting and Monte Carlo tournament simulation. Users can browse team statistics, view model-generated win probabilities for each fixture, submit anonymous outcome predictions, see how the community voted, and explore championship probability rankings derived from 1,000 simulated tournaments — all without creating an account.

## Live Demo

> Live demo URL — add once deployed.

> **Screenshot:** Add a screenshot of the match detail page once deployed.

---

## Features

- **Model predictions** — win/draw/loss probabilities for every match, derived from a transparent weighted scoring formula (no black-box ML)
- **Plain-English explanations** — every prediction includes a human-readable summary of the key factors
- **Community voting** — anonymous outcome predictions with live percentage breakdowns; one vote per browser session per match
- **Tournament forecast** — Monte Carlo simulation (default 1,000 runs) producing championship, final, and group-advance probabilities for every team
- **News sentiment** — per-team sentiment scores derived from recent World Cup headlines via VADER
- **Live data ingestion** — background worker syncs teams and fixtures from football-data.org every 15 minutes
- **Health probes** — `/health/live` (liveness) and `/health/ready` (readiness, checks PostgreSQL + Redis)
- **Zero-dependency seed data** — 8 teams and 12 fixtures included; the app runs without any external API keys

---

## Architecture

```mermaid
flowchart TD
    Browser["Browser"]
    Frontend["Next.js 15\n(port 3000)"]
    Backend["FastAPI\n(port 8000)"]
    PG["PostgreSQL 16\n(port 5432)"]
    Redis["Redis 7\n(port 6379)"]
    Worker["Background Worker\n(asyncio, 15-min cycle)"]
    FD["football-data.org\n(v4 API)"]
    NA["NewsAPI.org"]

    Browser -->|HTTP| Frontend
    Frontend -->|server-side fetch| Backend
    Backend -->|SQL async| PG
    Backend -->|cache-aside| Redis
    Worker -->|pg_try_advisory_lock| PG
    Worker -->|HTTP + backoff| FD
    Backend -->|on-demand HTTP| NA
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for a detailed walk-through of every component, the request lifecycle, the caching strategy, and failure modes.

---

## Technology Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Frontend | Next.js (App Router) | 15 |
| Frontend | React | 19 |
| Frontend | TypeScript + Tailwind CSS | — |
| Backend | FastAPI | ≥ 0.115 |
| Backend | Python | 3.12 |
| Backend | SQLAlchemy (async) | 2.0 |
| Backend | asyncpg | ≥ 0.29 |
| Backend | Alembic | ≥ 1.13 |
| Backend | pydantic-settings | ≥ 2.3 |
| Backend | redis[asyncio] | ≥ 5.0 |
| Backend | vaderSentiment | 3.3.2 |
| Backend | slowapi | ≥ 0.1.9 |
| Database | PostgreSQL | 16 |
| Cache | Redis | 7 |
| Infra | Docker Compose | v2 |
| Testing (backend) | pytest + pytest-asyncio | — |
| Testing (frontend) | Vitest + Playwright | — |

---

## Local Setup

### Option A — Docker Compose (recommended)

**Prerequisites:** Docker and Docker Compose v2.

```bash
# 1. Clone and configure
git clone https://github.com/alonzocastro3/cupcast.git
cd cupcast
cp .env.example .env          # defaults work out of the box

# 2. Start all five services
docker compose up --build

# 3. Apply database migrations
docker compose exec backend alembic upgrade head

# 4. Load seed data (8 teams, 12 fixtures)
docker compose exec backend python -m app.seed
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:8000 |
| Interactive API docs | http://localhost:8000/docs |
| ReDoc | http://localhost:8000/redoc |

### Option B — Native development

**Prerequisites:** Python 3.12, Node.js 20+, a running PostgreSQL 16 instance, a running Redis 7 instance.

**Backend:**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -e ".[dev]"
cp .env.example .env               # edit DATABASE_URL and REDIS_URL
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

**Frontend:**

```bash
cd frontend
cp .env.local.example .env.local   # defaults work for local backend
npm install
npm run dev
```

**Background worker (optional — needed for live data sync):**

```bash
cd backend
source .venv/bin/activate
python -m app.worker.main
```

---

## Environment Variables

### Key backend variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | `postgresql+asyncpg://cupcast:cupcast@localhost:5432/cupcast` | PostgreSQL connection string |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string |
| `CORS_ORIGINS` | `http://localhost:3000` | Comma-separated allowed origins |
| `ENVIRONMENT` | `development` | `development`, `production`, or `test` |
| `FOOTBALL_API_KEY` | _(none)_ | football-data.org key — data sync skipped when absent |
| `NEWS_API_KEY` | _(none)_ | NewsAPI.org key — news endpoint returns empty list when absent |
| `SYNC_INTERVAL_SECONDS` | `900` | Background worker sync interval |

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full variable reference and production configuration checklist.

### Key frontend variables

| Variable | Description |
|----------|-------------|
| `NEXT_PUBLIC_API_URL` | Backend base URL used by client components (default: `http://localhost:8000`) |
| `API_URL` | Server-only backend URL for Docker internal routing (e.g. `http://backend:8000`) |
| `NEXT_PUBLIC_SITE_URL` | Public site URL for Open Graph metadata |

---

## Testing

### Backend (pytest)

Tests run against a dedicated `cupcast_test` database that the test suite creates automatically.

```bash
# Via Docker
docker compose exec backend pytest -v

# Locally
cd backend && pytest -v

# Coverage report
cd backend && pytest --cov=app --cov-report=term-missing
```

### Frontend unit tests (Vitest)

28 tests across 2 test files covering `PredictionForm` and `SentimentCard`.

```bash
cd frontend && npm test
```

### Frontend end-to-end tests (Playwright)

10 journeys: homepage, match list, match detail, model probabilities, prediction submit, community update, duplicate handling, tournament forecast, teams + news, mobile navigation.

Requires the backend and frontend to be running.

```bash
# Start backend
docker compose up -d

# Start frontend dev server
cd frontend && npm run dev

# Run E2E tests (headless Chromium)
cd frontend && npm run e2e

# Interactive UI mode
cd frontend && npm run e2e:ui
```

Traces and screenshots are saved to `frontend/playwright-results/` on failure only.

### Linting and type checking

```bash
# Python
cd backend && ruff check .

# TypeScript
cd frontend && npm run type-check
cd frontend && npm run lint
```

---

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for full instructions covering:

- Vercel (frontend) + containerised backend — recommended path
- Self-hosted Docker Compose on a VPS
- Database migration safety rules and rollback procedure
- Production environment variable checklist
- Smoke test script

---

## Prediction Model Methodology

The model lives in `backend/app/prediction_engine/` (version `1.0.0`). It is a deterministic weighted scoring formula — no trained ML model, no external model weights.

### Feature extraction

Each team's strength score is a weighted sum of six normalized features:

| Feature | Weight | Formula |
|---------|--------|---------|
| Attacking | 25% | `goals_for / (goals_for + goals_against)` — default 0.5 |
| Elo | 25% | `1 / (1 + exp(-(elo_rating − 1500) / 200))` |
| Defensive | 20% | `1 − goals_against / (goals_for + goals_against)` |
| FIFA ranking | 20% | `1 − log(rank) / log(210)` — rank 1 → 1.0 |
| Recent form | 5% | `recent_form_score` clamped to [0, 1] |
| Win rate | 5% | `wins / (wins + draws + losses)` |

### Scoring and probability

```
home_score = weighted_sum(home_features) + 0.05   # home advantage
away_score = weighted_sum(away_features)
draw_score = 0.30 × (home_score + away_score) / 2

[p_home, p_draw, p_away] = softmax([home_score, draw_score, away_score])
```

Probabilities are clamped to [0.01, 0.98] and re-normalised to ensure the sum is exactly 1.0.

**Confidence** is scaled as `(max_probability − 0.333) / 0.667` — how far the leading outcome sits above a uniform three-way split.

> **Accuracy note:** The model has not been back-tested against historical match results. Feature weights were chosen by domain reasoning, not optimisation. Predictions are structurally reasonable but empirically unvalidated.

---

## Tournament Simulation Methodology

`GET /api/v1/simulations/tournament` runs N independent Monte Carlo simulations (default 1,000; range 100–10,000) of the full tournament.

**Group stage:** round-robin within each group, 3/1/0 points, top 2 advance. Tie-breaking order: points → goal difference → goals scored → alphabetical team code. Goal counts are synthetic (used only for tie-breaking).

**Knockout:** adjacent groups are paired (Group A winner vs Group B runner-up, and vice versa). Drawn knockout matches are resolved by a 50/50 coin flip (penalty-shootout proxy).

**Optimisation:** the prediction model is deterministic, so each team pair is evaluated only once and the result is cached across all N simulations.

### Documented limitations

1. Goal counts are synthetic — the model predicts win/draw/loss probabilities, not scores
2. Home advantage (+0.05) is always applied to the "first" team in each pairing; no neutral-ground mode
3. Tie-breaking uses no head-to-head record within groups
4. Knockout draws are resolved by a coin flip, not an extra-time model
5. For a 2-group bracket, `group_advance`, `quarterfinal`, and `semifinal` probabilities are identical
6. Probabilities reflect historical statistics stored in the database; real-time form is not captured

---

## Data Sources

| Source | Tier | Used for |
|--------|------|---------|
| [football-data.org](https://www.football-data.org/) v4 | Free | Team names, country codes, flags, group assignments, fixture schedule, live scores |
| [NewsAPI.org](https://newsapi.org/) | Free developer | English-language World Cup headlines for sentiment analysis |
| VADER lexicon (bundled) | — | Rule-based sentiment scoring of article titles and summaries |
| Seed data (hardcoded) | — | 8 teams (Groups A & B), 12 group-stage matches — no API keys required |

Both external APIs enforce rate limits. The football-data.org adapter retries on 429 and 5xx with exponential backoff (1 s, 2 s, 4 s). NewsAPI queries are cached in Redis for 10 minutes to avoid redundant requests.

---

## Known Limitations

- **No model accuracy evaluation.** The prediction engine has not been back-tested against historical World Cup outcomes. Probabilities should be treated as illustrative, not predictive.
- **Heuristic draw baseline.** The draw score (`0.30 × average team strength`) is not empirically calibrated.
- **Fixed home advantage.** The +0.05 home bonus does not vary by venue or team.
- **VADER is designed for social media, not sports journalism.** Sentiment scores are approximate; sarcasm and irony in headlines are not handled.
- **Seed data is minimal.** The built-in seed covers only 8 teams. A live football-data.org API key is needed for a full 32-team tournament.
- **Single-replica caching.** Cache keys embed pagination parameters, leading to low hit rates for diverse query combinations.
- **No authentication.** The duplicate-prediction check relies on a client-generated session ID; it is not tamper-resistant.

---

## Future Improvements

These are ideas for future development — none are currently implemented.

- Back-test the model against historical World Cup and international results; report Brier score and log-loss
- Train and evaluate a logistic regression or gradient-boosted model as an alternative to the rule-based scorer; swap in via the `ModelPredictor` interface without API changes
- Add a score prediction model (goals scored distribution) to replace synthetic tie-breaking goals
- Implement neutral-ground mode (remove home advantage for knockout rounds at neutral venues)
- Add authentication and persistent user profiles to track prediction accuracy over time
- Export tournament forecast data as CSV
- Add push notifications for live match score updates
- Expand sentiment analysis to include social media signals (Reddit, X/Twitter)
- Add head-to-head record as a feature in the prediction model
- Implement cache warming on startup to reduce cold-start latency

---

## Further Reading

| Document | Purpose |
|----------|---------|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Detailed system design, component descriptions, failure modes |
| [API.md](API.md) | Full API reference with example requests and responses |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Production deployment guide |
