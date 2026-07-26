"""
Tests for production-hardening features (Phase: Production).

Covers:
- Security headers on all responses
- Request ID propagation
- Centralized exception handler (no stack-trace leakage)
- Rate limiting on POST /api/v1/matches/{id}/predictions
"""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient

# ── Security headers ──────────────────────────────────────────────────────────

class TestSecurityHeaders:
    @pytest.mark.asyncio
    async def test_x_content_type_options(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert resp.headers["x-content-type-options"] == "nosniff"

    @pytest.mark.asyncio
    async def test_x_frame_options(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert resp.headers["x-frame-options"] == "DENY"

    @pytest.mark.asyncio
    async def test_x_xss_protection_disabled(self, client: AsyncClient) -> None:
        # Set to "0" — let CSP handle XSS, not the legacy filter
        resp = await client.get("/health/live")
        assert resp.headers["x-xss-protection"] == "0"

    @pytest.mark.asyncio
    async def test_referrer_policy(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert resp.headers["referrer-policy"] == "strict-origin-when-cross-origin"

    @pytest.mark.asyncio
    async def test_permissions_policy(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert "permissions-policy" in resp.headers

    @pytest.mark.asyncio
    async def test_no_hsts_outside_production(self, client: AsyncClient) -> None:
        # HSTS must only be set when environment == "production"
        resp = await client.get("/health/live")
        assert "strict-transport-security" not in resp.headers

    @pytest.mark.asyncio
    async def test_security_headers_on_404(self, client: AsyncClient) -> None:
        # Use a routing-level 404 (no DB needed) to verify middleware applies headers
        resp = await client.get("/api/v1/nonexistent-route")
        assert resp.headers.get("x-content-type-options") == "nosniff"

    @pytest.mark.asyncio
    async def test_security_headers_on_422(self, client: AsyncClient) -> None:
        resp = await client.get("/api/v1/matches", params={"limit": "not_a_number"})
        assert resp.headers.get("x-content-type-options") == "nosniff"


# ── Request ID ────────────────────────────────────────────────────────────────

class TestRequestID:
    @pytest.mark.asyncio
    async def test_response_has_request_id_header(self, client: AsyncClient) -> None:
        resp = await client.get("/health/live")
        assert "x-request-id" in resp.headers
        assert resp.headers["x-request-id"]  # non-empty

    @pytest.mark.asyncio
    async def test_different_requests_get_different_ids(self, client: AsyncClient) -> None:
        r1 = await client.get("/health/live")
        r2 = await client.get("/health/live")
        assert r1.headers["x-request-id"] != r2.headers["x-request-id"]

    @pytest.mark.asyncio
    async def test_incoming_request_id_is_echoed(self, client: AsyncClient) -> None:
        custom_id = "test-id-abc123"
        resp = await client.get("/health/live", headers={"X-Request-ID": custom_id})
        assert resp.headers["x-request-id"] == custom_id


# ── Exception handling ────────────────────────────────────────────────────────

class TestExceptionHandling:
    @pytest.mark.asyncio
    async def test_unhandled_exception_returns_500(self, api_client: AsyncClient) -> None:
        with patch(
            "app.repositories.team.TeamRepository.list",
            new_callable=AsyncMock,
            side_effect=RuntimeError("db exploded"),
        ):
            resp = await api_client.get("/api/v1/teams")
        assert resp.status_code == 500

    @pytest.mark.asyncio
    async def test_error_response_does_not_leak_exception_message(
        self, api_client: AsyncClient
    ) -> None:
        with patch(
            "app.repositories.team.TeamRepository.list",
            new_callable=AsyncMock,
            side_effect=RuntimeError("secret internal detail"),
        ):
            resp = await api_client.get("/api/v1/teams")
        body = resp.text
        assert "secret internal detail" not in body
        assert "RuntimeError" not in body

    @pytest.mark.asyncio
    async def test_error_response_does_not_contain_traceback(
        self, api_client: AsyncClient
    ) -> None:
        with patch(
            "app.repositories.team.TeamRepository.list",
            new_callable=AsyncMock,
            side_effect=RuntimeError("boom"),
        ):
            resp = await api_client.get("/api/v1/teams")
        data = resp.json()
        assert "traceback" not in data  # debug=False in test env

    @pytest.mark.asyncio
    async def test_error_response_includes_request_id(self, api_client: AsyncClient) -> None:
        with patch(
            "app.repositories.team.TeamRepository.list",
            new_callable=AsyncMock,
            side_effect=RuntimeError("boom"),
        ):
            resp = await api_client.get("/api/v1/teams")
        assert "request_id" in resp.json()

    @pytest.mark.asyncio
    async def test_error_response_has_detail_field(self, api_client: AsyncClient) -> None:
        with patch(
            "app.repositories.team.TeamRepository.list",
            new_callable=AsyncMock,
            side_effect=RuntimeError("boom"),
        ):
            resp = await api_client.get("/api/v1/teams")
        assert "detail" in resp.json()
        assert resp.json()["detail"] == "Internal server error"


# ── Rate limiting ─────────────────────────────────────────────────────────────

class TestRateLimiting:
    """Rate limiting on POST /api/v1/matches/{id}/predictions.

    We submit to a non-existent match ID so the DB seed is not required —
    the rate-limit counter fires before the handler returns 404.
    """

    _URL = "/api/v1/matches/99999/predictions"
    _BODY = {"session_id": "s-000", "predicted_outcome": "home_win"}

    @pytest.mark.asyncio
    async def test_first_request_is_not_rate_limited(self, api_client: AsyncClient) -> None:
        resp = await api_client.post(self._URL, json=self._BODY)
        # 404 is expected (no such match) — confirm it's NOT a rate limit error
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_eleventh_request_returns_429(self, api_client: AsyncClient) -> None:
        for i in range(10):
            body = {**self._BODY, "session_id": f"s-{i:03}"}
            r = await api_client.post(self._URL, json=body)
            assert r.status_code == 404, f"Expected 404 on request {i + 1}, got {r.status_code}"

        r = await api_client.post(self._URL, json={**self._BODY, "session_id": "s-010"})
        assert r.status_code == 429

    @pytest.mark.asyncio
    async def test_rate_limit_response_has_detail(self, api_client: AsyncClient) -> None:
        for i in range(10):
            await api_client.post(self._URL, json={**self._BODY, "session_id": f"s-{i:03}"})

        r = await api_client.post(self._URL, json={**self._BODY, "session_id": "s-010"})
        assert "detail" in r.json()

    @pytest.mark.asyncio
    async def test_rate_limit_response_has_retry_after_header(
        self, api_client: AsyncClient
    ) -> None:
        for i in range(10):
            await api_client.post(self._URL, json={**self._BODY, "session_id": f"s-{i:03}"})

        r = await api_client.post(self._URL, json={**self._BODY, "session_id": "s-010"})
        assert "retry-after" in r.headers

    @pytest.mark.asyncio
    async def test_get_endpoints_are_not_rate_limited(self, api_client: AsyncClient) -> None:
        # GET endpoints have no rate limit — should never return 429
        for _ in range(15):
            r = await api_client.get("/health/live")
            assert r.status_code == 200
