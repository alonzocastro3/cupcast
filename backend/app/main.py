"""CupCast API — application entry point.

Middleware order (add_middleware is applied in reverse; last call = outermost):
  SecurityHeaders  ← wraps everything; adds headers to all responses including
    TrustedHost      ← rejects bad Host headers before any work is done
      SlowAPI          ← rate-limits before request state is touched
        RequestID        ← assigns X-Request-ID early
          RequestLogging   ← measures duration, logs with the request ID
            CORS           ← handles pre-flight; innermost
              route handler
"""

from __future__ import annotations

import logging
import traceback

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.config import settings
from app.limiter import limiter
from app.logging_config import configure_logging
from app.middleware import RequestIDMiddleware, RequestLoggingMiddleware, SecurityHeadersMiddleware
from app.routers import health, matches, news, sentiment, simulations, teams

# Configure logging before anything else touches the logging system.
configure_logging(
    log_level=settings.log_level,
    use_json=settings.environment == "production",
)

logger = logging.getLogger(__name__)

# ── Application ───────────────────────────────────────────────────────────────

app = FastAPI(
    title="CupCast API",
    version="0.1.0",
    # Suppress the interactive docs in production to reduce attack surface.
    docs_url="/docs" if settings.environment != "production" else None,
    redoc_url="/redoc" if settings.environment != "production" else None,
)

# ── Rate limiting ─────────────────────────────────────────────────────────────

app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)

# ── Exception handlers ────────────────────────────────────────────────────────
# Register RateLimitExceeded before the generic Exception handler; Starlette
# walks exception.__mro__ so the most-specific match is always used first.


@app.exception_handler(RateLimitExceeded)
async def _rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None)
    body: dict = {"detail": "Too many requests — please slow down."}
    if request_id:
        body["request_id"] = request_id
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content=body,
        headers={"Retry-After": "60"},
    )


@app.exception_handler(Exception)
async def _unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    request_id = getattr(request.state, "request_id", None)
    logger.exception(
        "unhandled_exception",
        extra={
            "request_id": request_id,
            "method": request.method,
            "path": request.url.path,
        },
    )
    body: dict = {"detail": "Internal server error"}
    if request_id:
        body["request_id"] = request_id
    # Only expose tracebacks when debug mode is explicitly enabled — never in production.
    if settings.debug:
        body["traceback"] = traceback.format_exc()
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content=body,
    )


# ── Middleware stack ──────────────────────────────────────────────────────────
# Registered innermost-first; last registration becomes the outermost wrapper.

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-Request-ID"],
    expose_headers=["X-Request-ID"],
    max_age=600,
)

app.add_middleware(RequestLoggingMiddleware)
app.add_middleware(RequestIDMiddleware)

if settings.allowed_hosts != ["*"]:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts)

app.add_middleware(
    SecurityHeadersMiddleware,
    hsts=settings.environment == "production",
)

# ── Routers ───────────────────────────────────────────────────────────────────

app.include_router(health.router)
app.include_router(teams.router)
app.include_router(matches.router)
app.include_router(news.router)
app.include_router(sentiment.router)
app.include_router(simulations.router)
