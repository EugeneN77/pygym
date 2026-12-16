"""Shared web plumbing: templates, the current user, login/role/verification guards, responses."""

from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import urlencode

from fastapi import Depends, Request
from fastapi.responses import RedirectResponse, Response
from fastapi.templating import Jinja2Templates

from . import auth

HERE = Path(__file__).parent
templates = Jinja2Templates(directory=HERE / "templates")

ROLES = ("seeker", "recruiter")


class LoginRequired(Exception):
    pass




_UNSET = object()


def current_user(request: Request) -> dict | None:
    user = getattr(request.state, "user", _UNSET)
    if user is _UNSET:
        user = request.state.user = auth.session_user(request.cookies.get(auth.SESSION_COOKIE))
    return user


def require_user(request: Request) -> dict:
    user = current_user(request)
    if not user:
        raise LoginRequired()
    return user


class VerificationRequired(Exception):
    pass




def require_verified(user: dict = Depends(require_user)) -> dict:
    """Logged in and (when the server can send email) with a confirmed email address."""
    if not auth.can_use_app(user):
        raise VerificationRequired()
    return user


def _secure_cookies() -> bool:
    return os.environ.get("APP_BASE_URL", "").startswith("https://")


def _set_session_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        auth.SESSION_COOKIE, token, max_age=auth.SESSION_DAYS * 86400,
        httponly=True, samesite="lax", secure=_secure_cookies(), path="/",
    )


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _safe_next(nxt: str | None) -> str:
    # Only same-site paths, never '//evil.com' or 'https://…'.
    if nxt and nxt.startswith("/") and not nxt.startswith("//") and "\\" not in nxt:
        return nxt
    return "/"


def _redirect(url: str) -> RedirectResponse:
    return RedirectResponse(url, status_code=303)


def _render(request: Request, name: str, ctx: dict | None = None, status_code: int = 200):
    ctx = dict(ctx or {})
    user = current_user(request)
    ctx.setdefault("user", user)
    ctx.setdefault("needs_verification", bool(user) and not auth.can_use_app(user))
    if user and user.get("is_admin"):
        from . import db
        ctx.setdefault("moderation_count", len(db.moderation_queue()))
    return templates.TemplateResponse(request, name, ctx, status_code=status_code)


class WrongRole(Exception):
    """Signed in, but this page is for the other kind of account."""


def require_seeker(user: dict = Depends(require_user)) -> dict:
    if user["role"] != "seeker":
        raise WrongRole()
    return user


def require_recruiter(user: dict = Depends(require_user)) -> dict:
    if user["role"] != "recruiter":
        raise WrongRole()
    return user


def require_verified_seeker(user: dict = Depends(require_seeker)) -> dict:
    if not auth.can_use_app(user):
        raise VerificationRequired()
    return user


def require_verified_recruiter(user: dict = Depends(require_recruiter)) -> dict:
    if not auth.can_use_app(user):
        raise VerificationRequired()
    return user


def require_admin(user: dict = Depends(require_user)) -> dict:
    """Moderators only. Everyone else gets a plain 404, so the pages' existence isn't advertised."""
    from fastapi import HTTPException
    if not user.get("is_admin"):
        raise HTTPException(404, "Not found")
    return user
