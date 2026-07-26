"""Tests for liveness and readiness health probe endpoints."""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient


class TestLiveness:
    @pytest.mark.asyncio
    async def test_returns_200(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_body_has_status_ok(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert resp.json()["status"] == "ok"

    @pytest.mark.asyncio
    async def test_has_security_headers(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert resp.headers.get("x-content-type-options") == "nosniff"
        assert resp.headers.get("x-frame-options") == "DENY"

    @pytest.mark.asyncio
    async def test_has_request_id_header(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert "x-request-id" in resp.headers


class TestReadiness:
    @pytest.mark.asyncio
    async def test_returns_200_when_both_healthy(self, client: AsyncClient) -> None:
        with (
            patch("app.routers.health._check_postgres", new_callable=AsyncMock, return_value=True),
            patch("app.routers.health._check_redis", new_callable=AsyncMock, return_value=True),
        ):
            resp = await client.get("/health/ready")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ready"
        assert data["checks"]["postgres"] == "ok"
        assert data["checks"]["redis"] == "ok"

    @pytest.mark.asyncio
    async def test_returns_503_when_postgres_down(self, client: AsyncClient) -> None:
        with (
            patch("app.routers.health._check_postgres", new_callable=AsyncMock, return_value=False),
            patch("app.routers.health._check_redis", new_callable=AsyncMock, return_value=True),
        ):
            resp = await client.get("/health/ready")
        assert resp.status_code == 503
        data = resp.json()
        assert data["status"] == "unavailable"
        assert data["checks"]["postgres"] == "error"
        assert data["checks"]["redis"] == "ok"

    @pytest.mark.asyncio
    async def test_returns_503_when_redis_down(self, client: AsyncClient) -> None:
        with (
            patch("app.routers.health._check_postgres", new_callable=AsyncMock, return_value=True),
            patch("app.routers.health._check_redis", new_callable=AsyncMock, return_value=False),
        ):
            resp = await client.get("/health/ready")
        assert resp.status_code == 503
        data = resp.json()
        assert data["status"] == "unavailable"
        assert data["checks"]["redis"] == "error"

    @pytest.mark.asyncio
    async def test_returns_503_when_both_down(self, client: AsyncClient) -> None:
        with (
            patch("app.routers.health._check_postgres", new_callable=AsyncMock, return_value=False),
            patch("app.routers.health._check_redis", new_callable=AsyncMock, return_value=False),
        ):
            resp = await client.get("/health/ready")
        assert resp.status_code == 503

    @pytest.mark.asyncio
    async def test_response_has_both_check_keys(self, client: AsyncClient) -> None:
        with (
            patch("app.routers.health._check_postgres", new_callable=AsyncMock, return_value=True),
            patch("app.routers.health._check_redis", new_callable=AsyncMock, return_value=True),
        ):
            resp = await client.get("/health/ready")
        checks = resp.json()["checks"]
        assert "postgres" in checks
        assert "redis" in checks
