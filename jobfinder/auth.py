"""Accounts: password hashing, login sessions, email verification, password-reset tokens and rate limiting."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import re
import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any

from . import db, notifier

SESSION_COOKIE = "jf_session"
SESSION_DAYS = 30
RESET_MINUTES = 60
VERIFY_HOURS = 24
MIN_PASSWORD = 10
MAX_PASSWORD = 256

# scrypt parameters (n=2^15 uses ~32 MB and ~50-100 ms per hash).
_N, _R, _P = 2**15, 8, 1
_MAXMEM = 64 * 1024 * 1024

EMAIL_RE = re.compile(r"^[^@\s,;<>\"]+@[^@\s,;<>\"]+\.[^@\s,;<>\"]+$")


class AuthError(ValueError):
    pass


# ------------------------------------------------------------------ passwords

def normalize_email(email: str) -> str:
    return (email or "").strip().lower()


def check_new_credentials(email: str, password: str) -> None:
    if not EMAIL_RE.match(email) or len(email) > 254:
        raise AuthError("Enter a valid email address.")
    check_new_password(password)


def check_new_password(password: str) -> None:
    if len(password) < MIN_PASSWORD:
        raise AuthError(f"Use a password of at least {MIN_PASSWORD} characters.")
    if len(password) > MAX_PASSWORD:
        raise AuthError("That password is too long.")


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, maxmem=_MAXMEM, dklen=32)
    b64 = lambda b: base64.b64encode(b).decode()  # noqa: E731
    return f"scrypt${_N}${_R}${_P}${b64(salt)}${b64(dk)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        algo, n, r, p, salt, dk = stored.split("$")
        if algo != "scrypt":
            return False
        expected = base64.b64decode(dk)
        got = hashlib.scrypt(
            password[:MAX_PASSWORD].encode(), salt=base64.b64decode(salt),
            n=int(n), r=int(r), p=int(p), maxmem=_MAXMEM, dklen=len(expected),
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(got, expected)


# A real hash to check against when the email doesn't exist, so login takes the same time either way.
_DUMMY_HASH = hash_password(secrets.token_hex(16))


def authenticate(email: str, password: str) -> dict[str, Any] | None:
    user = db.get_user_by_email(normalize_email(email))
    if not user:
        verify_password(password, _DUMMY_HASH)
        return None
    return user if verify_password(password, user["password_hash"]) else None


def register(email: str, password: str, role: str = "seeker") -> dict[str, Any]:
    if role not in ("seeker", "recruiter"):
        raise AuthError("Choose whether you're looking for a job or hiring.")
    email = normalize_email(email)
    check_new_credentials(email, password)
    uid = db.create_user(email, hash_password(password), role)
    if uid is None:
        raise AuthError("An account with that email already exists. Log in instead.")
    return db.get_user(uid)


# ------------------------------------------------------------------ sessions

def _sha(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _iso(dt: datetime) -> str:
    return dt.replace(microsecond=0).isoformat()


def start_session(user_id: int) -> str:
    """Create a session and return the token to put in the cookie."""
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
    db.create_session(_sha(token), user_id, _iso(expires))
    return token


def session_user(token: str | None) -> dict[str, Any] | None:
    if not token or len(token) > 200:
        return None
    return db.session_user(_sha(token))


def end_session(token: str | None) -> None:
    if token:
        db.delete_session(_sha(token))


# ------------------------------------------------------------------ email verification

def verification_required() -> bool:
    """Accounts must confirm their email before using the app, whenever the server can send email.
    (Without email set up, e.g. in local development, there'd be no way to confirm.)"""
    return notifier.is_configured()


def is_account_verified(user: dict[str, Any]) -> bool:
    return db.is_email_verified(user["id"], user["email"])


def can_use_app(user: dict[str, Any]) -> bool:
    return not verification_required() or is_account_verified(user)


def send_verification(user: dict[str, Any], email: str, for_signup: bool = False) -> None:
    """Email a confirmation link for `email` (the account address or a notification address)."""
    email = normalize_email(email)
    user_key, addr_key = f"user:{user['id']}", f"addr:{email}"
    if verify_limiter.blocked(user_key, addr_key):
        raise AuthError("We've sent several confirmation emails recently. Check your inbox and spam folder, "
                        "or try again in an hour.")
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(hours=VERIFY_HOURS)
    db.create_email_verification(_sha(token), user["id"], email, _iso(expires))
    verify_limiter.hit(user_key, addr_key)
    try:
        notifier.send_verification(email, token, VERIFY_HOURS, for_signup)
    except notifier.NotifyError as e:
        raise AuthError(f"We couldn't send the confirmation email. {e}") from e


def pending_verification(token: str) -> dict[str, Any] | None:
    if not token or len(token) > 200:
        return None
    return db.get_email_verification(_sha(token))


def confirm_verification(token: str) -> dict[str, Any] | None:
    if not token or len(token) > 200:
        return None
    return db.confirm_email_verification(_sha(token))


# ------------------------------------------------------------------ password reset

def create_reset_token(user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    expires = datetime.now(timezone.utc) + timedelta(minutes=RESET_MINUTES)
    db.create_password_reset(_sha(token), user_id, _iso(expires))
    return token


def reset_user_id(token: str) -> int | None:
    if not token or len(token) > 200:
        return None
    return db.valid_password_reset(_sha(token))


def reset_password(token: str, new_password: str) -> int:
    uid = reset_user_id(token)
    if uid is None:
        raise AuthError("This reset link is invalid or has expired. Request a new one.")
    check_new_password(new_password)
    db.set_password(uid, hash_password(new_password))  # also uses up the token and signs out other sessions
    return uid


# ------------------------------------------------------------------ rate limiting

class RateLimiter:
    """In-memory sliding-window limiter (per process). Good enough for a single server."""

    def __init__(self, limit: int, window_seconds: int) -> None:
        self.limit, self.window = limit, window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def _prune(self, key: str, now: float) -> deque[float]:
        q = self._hits[key]
        while q and q[0] <= now - self.window:
            q.popleft()
        return q

    def blocked(self, *keys: str) -> bool:
        now = time.monotonic()
        with self._lock:
            return any(len(self._prune(k, now)) >= self.limit for k in keys)

    def hit(self, *keys: str) -> None:
        now = time.monotonic()
        with self._lock:
            for k in keys:
                self._prune(k, now).append(now)

    def clear(self, *keys: str) -> None:
        with self._lock:
            for k in keys:
                self._hits.pop(k, None)

    def reset_all(self) -> None:
        with self._lock:
            self._hits.clear()


login_limiter = RateLimiter(limit=8, window_seconds=15 * 60)      # failed logins per email / per IP
signup_limiter = RateLimiter(limit=10, window_seconds=60 * 60)    # sign-ups per IP
reset_limiter = RateLimiter(limit=5, window_seconds=60 * 60)      # reset emails per email / per IP
verify_limiter = RateLimiter(limit=4, window_seconds=60 * 60)     # confirmation emails per account / per address
