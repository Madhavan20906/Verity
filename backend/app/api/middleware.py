"""Security headers and request timing middleware."""
from __future__ import annotations

import time

import structlog
from fastapi import Request
from fastapi.responses import Response
from slowapi import Limiter
from slowapi.util import get_remote_address

log = structlog.get_logger()


def client_ip(request: Request) -> str:
    """Render sits behind Cloudflare, so the socket address is a proxy; Cloudflare sets the real client IP."""
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return request.headers.get("cf-connecting-ip") or forwarded or get_remote_address(request)


limiter = Limiter(key_func=client_ip)

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-XSS-Protection": "1; mode=block",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Content-Security-Policy": (
        "default-src 'none'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "connect-src 'self'; "
        "img-src 'self' data:; "
        "frame-ancestors 'none'"
    ),
}


async def security_headers_middleware(request: Request, call_next) -> Response:
    start = time.monotonic()
    response = await call_next(request)
    duration_ms = (time.monotonic() - start) * 1000

    for key, value in SECURITY_HEADERS.items():
        response.headers[key] = value

    response.headers["X-Response-Time"] = f"{duration_ms:.1f}ms"

    # Remove server fingerprinting
    # MutableHeaders has no .pop() in current Starlette.
    if "server" in response.headers:
        del response.headers["server"]

    log.debug(
        "http.request",
        method=request.method,
        path=request.url.path,
        status=response.status_code,
        duration_ms=round(duration_ms, 1),
    )
    return response
