"""Health probe endpoints.

/health/live  — liveness:  returns 200 as long as the process is running.
/health/ready — readiness: returns 200 only when PostgreSQL and Redis are
                reachable.  Returns 503 if either required dependency is down.

External providers (NewsAPI, football-data.org) are intentionally excluded
from the readiness check — their unavailability degrades features but does not
prevent the API from serving traffic.
"""

from __future__ import annotations

import logging

import sqlalchemy
from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.cache import redis_client
from app.database import engine

router = APIRouter(tags=["health"])
logger = logging.getLogger(__name__)


async def _check_postgres() -> bool:
    try:
        async with engine.connect() as conn:
            await conn.execute(sqlalchemy.text("SELECT 1"))
        return True
    except Exception:
        logger.exception("PostgreSQL health check failed")
        return False


async def _check_redis() -> bool:
    try:
        await redis_client.ping()
        return True
    except Exception:
        logger.exception("Redis health check failed")
        return False


@router.get("/health/live", summary="Liveness probe")
async def liveness() -> dict[str, str]:
    """Always returns 200 while the process is alive.

    Use this for container restart policies — it does NOT check dependencies.
    """
    return {"status": "ok"}


@router.get("/health/ready", summary="Readiness probe")
async def readiness() -> JSONResponse:
    """Returns 200 when all required dependencies are reachable, 503 otherwise.

    Orchestrators (Kubernetes, ECS) should gate traffic on this endpoint.
    """
    pg_ok = await _check_postgres()
    redis_ok = await _check_redis()
    all_ok = pg_ok and redis_ok

    return JSONResponse(
        status_code=200 if all_ok else 503,
        content={
            "status": "ready" if all_ok else "unavailable",
            "checks": {
                "postgres": "ok" if pg_ok else "error",
                "redis": "ok" if redis_ok else "error",
            },
        },
    )
