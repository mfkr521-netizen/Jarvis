"""Propagate authenticated Google identity into WebSocket request context."""

from __future__ import annotations

from http.cookies import SimpleCookie

from openjarvis.core.paths import tenant_context
from openjarvis.server.auth_sessions import (
    SESSION_COOKIE,
    google_auth_enabled,
    verify_session,
)


class TenantContextMiddleware:
    """Set account context for the duration of a Google-authenticated socket."""

    def __init__(self, app, api_key: str = "") -> None:  # noqa: ANN001
        self.app = app
        self.api_key = api_key

    async def __call__(self, scope, receive, send) -> None:  # noqa: ANN001
        if scope["type"] not in {"http", "websocket"} or not google_auth_enabled(
            self.api_key
        ):
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", ()))
        raw_cookie = headers.get(b"cookie", b"").decode("latin-1")
        cookies = SimpleCookie()
        cookies.load(raw_cookie)
        morsel = cookies.get(SESSION_COOKIE)
        identity = verify_session(morsel.value if morsel else None, self.api_key)
        state = scope.setdefault("state", {})
        state["user_id"] = identity["sub"] if identity else None
        state["user_email"] = identity["email"] if identity else None
        with tenant_context(identity["sub"] if identity else None):
            await self.app(scope, receive, send)
