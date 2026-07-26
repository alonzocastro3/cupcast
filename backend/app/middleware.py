"""Custom ASGI middleware for request instrumentation and security headers."""
from __future__ import annotations

import logging
import time
import uuid

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.config import settings

logger = logging.getLogger(__name__)

REQUEST_ID_HEADER = "X-Request-ID"


class RequestIDMiddleware(BaseHTTPMiddleware):
    """Assign a unique request ID to every request.

    Honour an incoming ``X-Request-ID`` header (useful when a proxy or test
    client injects one) and echo it back in the response.
    """

    async def dispatch(self, request: Request, call_next) -> Response:
        req_id = request.headers.get(REQUEST_ID_HEADER) or str(uuid.uuid4())
        request.state.request_id = req_id
        response = await call_next(request)
        response.headers[REQUEST_ID_HEADER] = req_id
        return response


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    """Log method, path, status code, and wall-clock duration for every request."""

    async def dispatch(self, request: Request, call_next) -> Response:
        start = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.info(
            "http_request",
            extra={
                "request_id": getattr(request.state, "request_id", "-"),
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Add defensive security headers to every response.

    Pass ``hsts=True`` in production (HTTPS-only deployments) to enable
    Strict-Transport-Security.

    Also acts as a last-resort exception barrier: exceptions that escape
    BaseHTTPMiddleware.call_next (due to anyio task-group propagation) are
    caught here and converted to a safe JSON 500 response, preventing raw
    tracebacks from reaching the ASGI server.
    """

    def __init__(self, app, *, hsts: bool = False) -> None:
        super().__init__(app)
        self._hsts = hsts

    async def dispatch(self, request: Request, call_next) -> Response:
        try:
            response = await call_next(request)
        except Exception:  # noqa: BLE001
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
            if settings.debug:
                import traceback
                body["traceback"] = traceback.format_exc()
            response = JSONResponse(status_code=500, content=body)
            if request_id:
                response.headers[REQUEST_ID_HEADER] = request_id

        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        # X-XSS-Protection is legacy; modern browsers rely on CSP. Set to 0 to
        # avoid the filter's own vulnerabilities while not conflicting with CSP.
        response.headers["X-XSS-Protection"] = "0"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
        if self._hsts:
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
        return response
