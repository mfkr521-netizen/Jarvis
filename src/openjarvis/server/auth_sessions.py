"""Short-lived signed sessions for Google-authenticated web users."""

from __future__ import annotations

import base64
import binascii
import hashlib
import hmac
import json
import os
import time
from typing import Any

SESSION_COOKIE = "openjarvis_session"
SESSION_MAX_AGE = 12 * 60 * 60
_SESSION_ISSUER = "openjarvis"


def google_auth_enabled(api_key: str) -> bool:
    """Require explicit opt-in and complete Google OAuth configuration."""
    return (
        os.environ.get("JARVIS_MULTIUSER_ENABLED", "").strip().lower()
        in {"1", "true", "yes"}
        and bool(api_key)
        and bool(os.environ.get("GOOGLE_CLIENT_ID"))
        and bool(os.environ.get("GOOGLE_CLIENT_SECRET"))
        and bool(os.environ.get("GOOGLE_REDIRECT_URI"))
    )


def _signing_key(api_key: str) -> bytes:
    return hmac.new(
        api_key.encode("utf-8"),
        b"openjarvis-google-session-v1",
        hashlib.sha256,
    ).digest()


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def issue_session(
    subject: str,
    email: str,
    api_key: str,
    *,
    now: int | None = None,
) -> str:
    """Create an integrity-protected session token for a verified Google user."""
    if not subject or not subject.strip():
        raise ValueError("Google subject must not be empty")
    if not email or not email.strip():
        raise ValueError("Google email must not be empty")
    if not api_key:
        raise ValueError("OPENJARVIS_API_KEY is required for web sessions")

    payload = json.dumps(
        {
            "email": email.strip().lower(),
            "exp": (int(time.time()) if now is None else now) + SESSION_MAX_AGE,
            "iss": _SESSION_ISSUER,
            "sub": subject.strip(),
        },
        separators=(",", ":"),
        sort_keys=True,
    ).encode("utf-8")
    encoded = _b64url(payload)
    signature = hmac.new(
        _signing_key(api_key),
        encoded.encode("ascii"),
        hashlib.sha256,
    ).digest()
    return f"{encoded}.{_b64url(signature)}"


def verify_session(
    token: str | None,
    api_key: str,
    *,
    now: int | None = None,
) -> dict[str, Any] | None:
    """Verify a session token, returning its identity or ``None`` if invalid."""
    if not token or len(token) > 4096 or not api_key:
        return None
    try:
        encoded, signature_text = token.split(".", 1)
        signature = base64.b64decode(
            signature_text + "=" * (-len(signature_text) % 4),
            altchars=b"-_",
            validate=True,
        )
        expected = hmac.new(
            _signing_key(api_key),
            encoded.encode("ascii"),
            hashlib.sha256,
        ).digest()
        if not hmac.compare_digest(signature, expected):
            return None

        payload_bytes = base64.b64decode(
            encoded + "=" * (-len(encoded) % 4),
            altchars=b"-_",
            validate=True,
        )
        payload = json.loads(payload_bytes)
    except (
        UnicodeDecodeError,
        UnicodeEncodeError,
        ValueError,
        binascii.Error,
        json.JSONDecodeError,
    ):
        return None

    if not isinstance(payload, dict) or payload.get("iss") != _SESSION_ISSUER:
        return None
    subject = payload.get("sub")
    email = payload.get("email")
    expires = payload.get("exp")
    current_time = int(time.time()) if now is None else now
    if (
        not isinstance(subject, str)
        or not subject.strip()
        or not isinstance(email, str)
        or not email.strip()
        or not isinstance(expires, int)
        or isinstance(expires, bool)
        or expires <= current_time
    ):
        return None
    return {"sub": subject, "email": email}
