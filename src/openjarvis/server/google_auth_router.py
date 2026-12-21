"""Google sign-in routes for the account-isolated web application."""

from __future__ import annotations

import hmac
import logging
import os
import secrets
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse

from openjarvis.server.auth_sessions import (
    SESSION_COOKIE,
    SESSION_MAX_AGE,
    google_auth_enabled,
    issue_session,
    verify_session,
)

logger = logging.getLogger(__name__)
_STATE_COOKIE = "openjarvis_google_oauth_state"
_GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
_GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
_STATE_MAX_AGE = 600


def _secure_cookie(request: Request) -> bool:
    return (
        request.url.scheme == "https" or os.environ.get("RENDER", "").lower() == "true"
    )


def _verify_google_id_token(token: str, client_id: str) -> dict[str, object]:
    try:
        from google.auth.exceptions import GoogleAuthError
        from google.auth.transport.requests import Request as GoogleRequest
        from google.oauth2 import id_token
        from requests.exceptions import RequestException
    except ImportError as exc:
        raise HTTPException(
            status_code=503,
            detail="Google sign-in dependencies are unavailable on this server",
        ) from exc

    try:
        claims = id_token.verify_oauth2_token(token, GoogleRequest(), client_id)
    except (GoogleAuthError, RequestException, ValueError) as exc:
        logger.info("Google ID token verification failed: %s", exc)
        raise HTTPException(status_code=401, detail="Invalid Google sign-in") from exc

    if (
        claims.get("iss") not in {"accounts.google.com", "https://accounts.google.com"}
        or claims.get("email_verified") is not True
        or not isinstance(claims.get("sub"), str)
        or not claims["sub"]
        or not isinstance(claims.get("email"), str)
        or not claims["email"]
    ):
        raise HTTPException(status_code=401, detail="Google account is not verified")
    return claims


def create_google_auth_router(api_key: str) -> APIRouter:
    """Create auth endpoints, disabled until multi-user isolation is enabled."""
    router = APIRouter(prefix="/api/auth", tags=["authentication"])

    @router.get("/session")
    async def session(request: Request) -> dict[str, object]:
        enabled = google_auth_enabled(api_key)
        identity = (
            verify_session(request.cookies.get(SESSION_COOKIE), api_key)
            if enabled
            else None
        )
        payload = {
            "enabled": enabled,
            "authenticated": identity is not None,
            "email": identity["email"] if identity else None,
            "subject": identity["sub"] if identity else None,
        }
        return JSONResponse(
            payload,
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate",
                "Pragma": "no-cache",
                "Vary": "Cookie",
            },
        )

    @router.get("/google/start")
    async def google_start(request: Request) -> Response:
        if not google_auth_enabled(api_key):
            raise HTTPException(status_code=404, detail="Google sign-in is not enabled")

        state = secrets.token_urlsafe(32)
        query = urlencode(
            {
                "client_id": os.environ["GOOGLE_CLIENT_ID"],
                "redirect_uri": os.environ["GOOGLE_REDIRECT_URI"],
                "response_type": "code",
                "scope": "openid email profile",
                "state": state,
                "prompt": "select_account",
            }
        )
        response = RedirectResponse(f"{_GOOGLE_AUTH_URL}?{query}", status_code=302)
        response.set_cookie(
            _STATE_COOKIE,
            state,
            max_age=_STATE_MAX_AGE,
            httponly=True,
            secure=_secure_cookie(request),
            samesite="lax",
            path="/api/auth/google",
        )
        return response

    @router.get("/google/callback")
    async def google_callback(
        request: Request,
        code: str = "",
        state: str = "",
        error: str = "",
    ) -> Response:
        if not google_auth_enabled(api_key):
            raise HTTPException(status_code=404, detail="Google sign-in is not enabled")
        if error or not code:
            raise HTTPException(
                status_code=401, detail="Google sign-in was not completed"
            )
        expected_state = request.cookies.get(_STATE_COOKIE, "")
        if not expected_state or not hmac.compare_digest(state, expected_state):
            raise HTTPException(status_code=400, detail="Invalid Google sign-in state")

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                token_response = await client.post(
                    _GOOGLE_TOKEN_URL,
                    data={
                        "client_id": os.environ["GOOGLE_CLIENT_ID"],
                        "client_secret": os.environ["GOOGLE_CLIENT_SECRET"],
                        "code": code,
                        "grant_type": "authorization_code",
                        "redirect_uri": os.environ["GOOGLE_REDIRECT_URI"],
                    },
                )
                token_response.raise_for_status()
                token_body = token_response.json()
        except (httpx.HTTPError, ValueError) as exc:
            logger.warning("Google OAuth code exchange failed: %s", exc)
            raise HTTPException(
                status_code=502,
                detail="Google sign-in could not be completed",
            ) from exc

        google_token = (
            token_body.get("id_token") if isinstance(token_body, dict) else None
        )
        if not isinstance(google_token, str) or not google_token:
            raise HTTPException(
                status_code=502, detail="Google did not return an ID token"
            )
        identity = _verify_google_id_token(
            google_token,
            os.environ["GOOGLE_CLIENT_ID"],
        )
        session_token = issue_session(
            str(identity["sub"]),
            str(identity["email"]),
            api_key,
        )
        response = RedirectResponse("/", status_code=303)
        response.delete_cookie(
            _STATE_COOKIE,
            path="/api/auth/google",
            secure=_secure_cookie(request),
            httponly=True,
            samesite="lax",
        )
        response.set_cookie(
            SESSION_COOKIE,
            session_token,
            max_age=SESSION_MAX_AGE,
            httponly=True,
            secure=_secure_cookie(request),
            samesite="lax",
            path="/",
        )
        return response

    @router.post("/logout")
    async def logout(request: Request) -> Response:
        response = Response(status_code=204)
        response.delete_cookie(
            SESSION_COOKIE,
            path="/",
            secure=_secure_cookie(request),
            httponly=True,
            samesite="lax",
        )
        return response

    return router
