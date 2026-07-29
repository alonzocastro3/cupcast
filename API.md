# CupCast API Reference

## Base URL

| Environment | URL |
|-------------|-----|
| Local (Docker / native) | `http://localhost:8000` |
| Production | Set via `API_URL` / `NEXT_PUBLIC_API_URL` environment variables |

Interactive documentation is available at `{base}/docs` (Swagger UI) and `{base}/redoc` in development. Both are disabled when `ENVIRONMENT=production`.

---

## Authentication

There is no authentication. All endpoints are public.

Community predictions use a client-generated `session_id` (UUID v4) stored in the browser's `localStorage`. This is not a security token — it exists only to prevent the same browser session from submitting duplicate predictions for the same match.

---

## Common Conventions

**Content type:** all request and response bodies are `application/json`.

**Pagination:** list endpoints return a consistent shape:

```json
{
  "items": [...],
  "total": 32,
  "limit": 20,
  "offset": 0
}
```

**Error format:** FastAPI default — a single `detail` field. Some errors include a `request_id` for log correlation.

```json
{ "detail": "Match 99 not found" }
{ "detail": "Too many requests — please slow down.", "request_id": "a1b2c3d4-..." }
```

**Request tracing:** every response includes an `X-Request-ID` header (UUID v4). Clients may inject their own value in the request header and it will be echoed back.

**Rate limiting:** `POST /api/v1/matches/{id}/predictions` is limited to **10 requests per minute per IP**. Exceeding the limit returns `429 Too Many Requests` with `Retry-After: 60`.

---

## Error Status Code Reference

| Status | Meaning |
|--------|---------|
| 400 | Bad request / invalid host header |
| 404 | Resource not found |
| 409 | Conflict — session has already predicted this match |
| 422 | Validation error — invalid field values |
| 429 | Rate limit exceeded |
| 500 | Internal server error |
| 503 | Dependency unavailable (PostgreSQL or Redis down; or no teams in database for simulation) |

---

## Cache TTL Reference

| Endpoint | TTL |
|----------|-----|
| `GET /api/v1/teams` | 10 min |
| `GET /api/v1/teams/{id}` | 10 min |
| `GET /api/v1/matches` | 2 min |
| `GET /api/v1/matches/{id}` | 2 min |
| `GET /api/v1/matches/{id}/model-prediction` | 5 min |
| `GET /api/v1/matches/{id}/prediction-summary` | 30 s |
| `GET /api/v1/news` | 10 min |
| `GET /api/v1/sentiment` | 5 min |
| `GET /api/v1/teams/{id}/sentiment` | 5 min |
| `GET /api/v1/simulations/tournament` | 5 min |

`POST /api/v1/matches/{id}/predictions` immediately invalidates the prediction-summary cache key for that match.

---

## Endpoints

### Health

---

#### `GET /health/live`

**Liveness probe.** Returns 200 as long as the process is running. Does not check dependencies.

```bash
curl http://localhost:8000/health/live
```

**Response 200:**
```json
{ "status": "ok" }
```

---

#### `GET /health/ready`

**Readiness probe.** Returns 200 only when PostgreSQL and Redis are both reachable. Returns 503 if either dependency is down.

```bash
curl http://localhost:8000/health/ready
```

**Response 200:**
```json
{
  "status": "ready",
  "checks": {
    "postgres": "ok",
    "redis": "ok"
  }
}
```

**Response 503:**
```json
{
  "status": "unavailable",
  "checks": {
    "postgres": "error",
    "redis": "ok"
  }
}
```

---

### Teams

---

#### `GET /api/v1/teams`

List all teams (paginated).

**Query parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 20 | Max items to return |
| `offset` | integer | 0 | Number of items to skip |

```bash
curl "http://localhost:8000/api/v1/teams?limit=5&offset=0"
```

**Response 200:**
```json
{
  "items": [
    {
      "id": 1,
      "name": "Brazil",
      "country_code": "BRA",
      "group_name": "A",
      "flag_url": "https://crests.football-data.org/764.svg",
      "fifa_ranking": 5,
      "elo_rating": 2043,
      "recent_form_score": 0.78,
      "goals_for": 14,
      "goals_against": 3,
      "wins": 8,
      "draws": 2,
      "losses": 1,
      "extra_stats": null,
      "created_at": "2026-06-01T10:00:00Z",
      "updated_at": "2026-07-01T12:00:00Z"
    }
  ],
  "total": 32,
  "limit": 5,
  "offset": 0
}
```

---

#### `GET /api/v1/teams/{id}`

Get a single team by ID.

```bash
curl http://localhost:8000/api/v1/teams/1
```

**Response 200:** Same shape as a single item from the list above.

**Response 404:**
```json
{ "detail": "Team 99 not found" }
```

---

### Matches

---

#### `GET /api/v1/matches`

List matches (paginated). Supports multiple filters — all are optional and combinable.

**Query parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `limit` | integer | Max items (default 20) |
| `offset` | integer | Items to skip (default 0) |
| `status` | string | Filter by status: `scheduled`, `live`, `finished`, `cancelled` |
| `stage` | string | Filter by stage slug, e.g. `group_a`, `final`, `semi_finals` |
| `team_id` | integer | Filter matches where team is home or away |

```bash
# All scheduled Group A matches
curl "http://localhost:8000/api/v1/matches?status=scheduled&stage=group_a"

# All matches involving team 1
curl "http://localhost:8000/api/v1/matches?team_id=1"

# Combined
curl "http://localhost:8000/api/v1/matches?status=live&limit=10&offset=0"
```

**Response 200:**
```json
{
  "items": [
    {
      "id": 1,
      "external_id": "417406",
      "home_team_id": 1,
      "away_team_id": 2,
      "kickoff_at": "2026-06-14T16:00:00Z",
      "status": "scheduled",
      "stage": "group_a",
      "venue": "SoFi Stadium",
      "home_score": null,
      "away_score": null,
      "created_at": "2026-06-01T10:00:00Z",
      "updated_at": "2026-06-01T10:00:00Z"
    }
  ],
  "total": 64,
  "limit": 20,
  "offset": 0
}
```

---

#### `GET /api/v1/matches/{id}`

Get a single match by ID.

```bash
curl http://localhost:8000/api/v1/matches/1
```

**Response 200:** Same shape as a single item from the list above.

**Response 404:**
```json
{ "detail": "Match 99 not found" }
```

---

#### `GET /api/v1/matches/{id}/model-prediction`

Model-generated win/draw/loss probability estimate for the match. Response is cached for 5 minutes.

```bash
curl http://localhost:8000/api/v1/matches/1/model-prediction
```

**Response 200:**
```json
{
  "match_id": 1,
  "home_team": {
    "id": 1,
    "name": "Brazil",
    "country_code": "BRA",
    "group_name": "A",
    "flag_url": "https://crests.football-data.org/764.svg",
    "fifa_ranking": 5,
    "elo_rating": 2043,
    "recent_form_score": 0.78,
    "goals_for": 14,
    "goals_against": 3,
    "wins": 8,
    "draws": 2,
    "losses": 1,
    "extra_stats": null,
    "created_at": "2026-06-01T10:00:00Z",
    "updated_at": "2026-07-01T12:00:00Z"
  },
  "away_team": { "...": "same shape as home_team" },
  "home_win_probability": 0.5124,
  "draw_probability": 0.2341,
  "away_win_probability": 0.2535,
  "predicted_outcome": "home_win",
  "confidence": 0.2686,
  "explanation": "Brazil are strong favourites driven by an elite Elo rating (2043) and excellent attacking output (82% of combined goals). Mexico offer moderate resistance via a solid defensive record.",
  "model_version": "1.0.0"
}
```

**Notes:**
- `predicted_outcome`: `"home_win"`, `"draw"`, or `"away_win"`
- `confidence`: `(max_probability − 0.333) / 0.667` — 0 means a coin flip, 1 means certainty
- Probabilities sum to exactly 1.0 (rounded to 4 decimal places)
- The model has not been empirically validated; do not treat these as calibrated probabilities

**Response 404:**
```json
{ "detail": "Match 99 not found" }
```

---

#### `GET /api/v1/matches/{id}/prediction-summary`

Aggregated community prediction breakdown for a match. Cached for 30 seconds; invalidated immediately when a new prediction is submitted.

```bash
curl http://localhost:8000/api/v1/matches/1/prediction-summary
```

**Response 200:**
```json
{
  "match_id": 1,
  "total_predictions": 151,
  "home_win_count": 91,
  "draw_count": 30,
  "away_win_count": 30,
  "home_win_percentage": 60.26,
  "draw_percentage": 19.87,
  "away_win_percentage": 19.87
}
```

**Response 404:**
```json
{ "detail": "Match 99 not found" }
```

---

#### `POST /api/v1/matches/{id}/predictions`

Submit an anonymous community prediction. Rate-limited to 10 requests per minute per IP. Returns 201 on success.

**Request body:**

| Field | Type | Required | Constraints |
|-------|------|----------|------------|
| `session_id` | string | yes | 1–36 characters; client-generated UUID stored in localStorage |
| `predicted_outcome` | string | yes | `"home_win"`, `"draw"`, or `"away_win"` |
| `predicted_home_score` | integer | no | ≥ 0; must be paired with `predicted_away_score`; must be consistent with `predicted_outcome` |
| `predicted_away_score` | integer | no | ≥ 0; must be paired with `predicted_home_score` |

```bash
# Outcome only
curl -X POST http://localhost:8000/api/v1/matches/1/predictions \
  -H "Content-Type: application/json" \
  -d '{"session_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890", "predicted_outcome": "home_win"}'

# With score prediction
curl -X POST http://localhost:8000/api/v1/matches/1/predictions \
  -H "Content-Type: application/json" \
  -d '{
    "session_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "predicted_outcome": "home_win",
    "predicted_home_score": 2,
    "predicted_away_score": 1
  }'
```

**Response 201:**
```json
{
  "prediction": {
    "id": 42,
    "match_id": 1,
    "session_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
    "predicted_outcome": "home_win",
    "predicted_home_score": 2,
    "predicted_away_score": 1,
    "created_at": "2026-06-14T15:30:00Z"
  },
  "community_summary": {
    "match_id": 1,
    "total_predictions": 152,
    "home_win_count": 92,
    "draw_count": 30,
    "away_win_count": 30,
    "home_win_percentage": 60.53,
    "draw_percentage": 19.74,
    "away_win_percentage": 19.74
  }
}
```

**Error responses:**

| Status | Reason |
|--------|--------|
| 404 | Match not found |
| 409 | This `session_id` has already predicted this match |
| 422 | Invalid field values (bad outcome value, negative score, score/outcome mismatch, only one score provided) |
| 429 | Rate limit exceeded (10 req/min/IP) |

---

### News

---

#### `GET /api/v1/news`

Fetch recent World Cup news articles from NewsAPI.org. Cached for 10 minutes. Returns an empty list if `NEWS_API_KEY` is not configured.

**Query parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | integer | 20 | Max articles to return |
| `offset` | integer | 0 | Articles to skip |
| `team_code` | string | — | Filter articles mentioning a specific team (e.g. `BRA`) |

```bash
curl "http://localhost:8000/api/v1/news?limit=5"
curl "http://localhost:8000/api/v1/news?team_code=BRA"
```

**Response 200:**
```json
{
  "items": [
    {
      "id": "sha256-derived-id",
      "title": "Brazil squad announcement ahead of Group A opener",
      "summary": "Dorival Júnior named a 26-man squad...",
      "url": "https://example.com/article",
      "published_at": "2026-06-10T09:00:00Z",
      "source": "BBC Sport",
      "related_team_codes": ["BRA"]
    }
  ],
  "total": 47,
  "limit": 5,
  "offset": 0
}
```

---

### Sentiment

---

#### `GET /api/v1/sentiment`

News sentiment scores aggregated across all teams. Per-article breakdown is omitted from this endpoint to keep the payload small. Cached for 5 minutes.

```bash
curl http://localhost:8000/api/v1/sentiment
```

**Response 200:**
```json
{
  "metadata": {
    "analyzer": "vader-lexicon-v3.3",
    "disclaimer": "Scores reflect sentiment in sampled English-language news headlines and summaries only. They are not representative of fan opinion or comprehensive media coverage. VADER was designed for social media text; sports journalism may reduce accuracy.",
    "sample_size": 47
  },
  "teams": [
    {
      "team_code": "BRA",
      "team_name": "Brazil",
      "article_count": 12,
      "average_score": 0.34,
      "label": "positive",
      "confidence": 0.72,
      "articles": []
    }
  ]
}
```

**Sentiment labels:** `"positive"` (compound ≥ 0.05), `"negative"` (compound ≤ −0.05), `"neutral"` (otherwise).

---

#### `GET /api/v1/teams/{id}/sentiment`

Sentiment for a single team, including per-article breakdown. Cached for 5 minutes.

```bash
curl http://localhost:8000/api/v1/teams/1/sentiment
```

**Response 200:**
```json
{
  "metadata": {
    "analyzer": "vader-lexicon-v3.3",
    "disclaimer": "...",
    "sample_size": 47
  },
  "team": {
    "team_code": "BRA",
    "team_name": "Brazil",
    "article_count": 12,
    "average_score": 0.34,
    "label": "positive",
    "confidence": 0.72,
    "articles": [
      {
        "article_id": "abc123",
        "title": "Brazil squad announcement ahead of Group A opener",
        "score": 0.52,
        "label": "positive",
        "confidence": 0.52
      }
    ]
  }
}
```

**Response 404:**
```json
{ "detail": "Team 99 not found" }
```

---

### Simulations

---

#### `GET /api/v1/simulations/tournament`

Monte Carlo tournament simulation. Runs N independent simulations of the full tournament and returns championship, final, and group-advance probabilities for every team. Cached for 5 minutes per (n, seed) combination.

**Query parameters:**

| Parameter | Type | Default | Constraints | Description |
|-----------|------|---------|-------------|-------------|
| `n` | integer | 1000 | 100–10000 | Number of Monte Carlo simulations |
| `seed` | integer | random | — | Random seed for reproducibility; omit for a fresh random seed |

```bash
# Default (1000 simulations, random seed)
curl http://localhost:8000/api/v1/simulations/tournament

# Reproducible result
curl "http://localhost:8000/api/v1/simulations/tournament?n=1000&seed=42"

# Quick estimate
curl "http://localhost:8000/api/v1/simulations/tournament?n=100"
```

**Response 200:**
```json
{
  "simulation_count": 1000,
  "model_version": "1.0.0",
  "random_seed": 1234567890,
  "generated_at": "2026-07-01T12:00:00Z",
  "teams": [
    {
      "team_code": "BRA",
      "team_name": "Brazil",
      "group": "A",
      "group_advance_probability": 0.873,
      "quarterfinal_probability": 0.873,
      "semifinal_probability": 0.873,
      "final_probability": 0.621,
      "championship_probability": 0.312
    }
  ],
  "metadata": {
    "algorithm": "Monte Carlo: N independent simulations of a round-robin group stage followed by a single-elimination knockout bracket",
    "goal_model": "Synthetic goals for tie-breaking only — winner draws from U[1,4], loser from U[0,winner-1]; draws both draw from U[0,3]",
    "tie_breaking": "Points → Goal Difference → Goals Scored → Alphabetical team code",
    "knockout_draws": "50/50 coin flip (penalty-shootout proxy; no extra-time model)",
    "limitations": [
      "Goal counts are synthetic — the model predicts win/draw/loss probabilities only, not scores",
      "Home advantage (+0.05) is applied to the first team in each pairing; no neutral-ground mode",
      "Tie-breaking uses no head-to-head record within groups",
      "Knockout draws are resolved by a coin flip, not an extra-time model",
      "For a 2-group bracket, group_advance_probability, quarterfinal_probability, and semifinal_probability are equivalent (no separate QF round)",
      "Probabilities reflect historical statistics; real-time form changes are not captured"
    ]
  }
}
```

**Notes:**
- Teams are sorted by `championship_probability` descending
- For a 2-group seed dataset, `group_advance_probability`, `quarterfinal_probability`, and `semifinal_probability` are identical — they all represent advancing from the group stage
- Results vary between calls with different seeds; use a fixed seed for reproducibility
- Higher `n` values produce more stable probability estimates at the cost of computation time

**Response 503:**
```json
{ "detail": "No teams in database — run the seed script first" }
```
