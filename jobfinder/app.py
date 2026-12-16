"""JobFinder web app: accounts, CV upload, extracted skills, scheduled AI job searches."""

from __future__ import annotations

import logging
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import HTMLResponse, PlainTextResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from . import ai, auth, db, notifier, scheduler
from .cv_parser import CVError, extract_text

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("jobfinder.app")

HERE = Path(__file__).parent
templates = Jinja2Templates(directory=HERE / "templates")
_scheduler = scheduler.Scheduler()

WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
JOB_STATUSES = ("new", "saved", "applied", "dismissed")
LIST_FIELDS = ("target_titles", "hard_skills", "soft_skills", "industries", "languages", "certifications", "locations")


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    if not os.environ.get("JOBFINDER_DISABLE_SCHEDULER"):
        _scheduler.start()
    yield
    _scheduler.stop()


app = FastAPI(title="JobFinder", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=HERE / "static"), name="static")


# ------------------------------------------------------------------ security plumbing

def _allowed_origins(request: Request) -> set[str]:
    hosts = {request.headers.get("host", "")}
    base = os.environ.get("APP_BASE_URL")
    if base:
        hosts.add(urlsplit(base).netloc)
    return {h.lower() for h in hosts if h}


@app.middleware("http")
async def security(request: Request, call_next):
    # Cross-site request forgery: browsers send Origin (or at least Referer) on form posts.
    # Reject state-changing requests that come from another site.
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        source = request.headers.get("origin") or request.headers.get("referer")
        if source and source != "null":
            if urlsplit(source).netloc.lower() not in _allowed_origins(request):
                return PlainTextResponse("Cross-site request blocked.", status_code=403)
        elif source == "null":
            return PlainTextResponse("Cross-site request blocked.", status_code=403)
    response: Response = await call_next(request)
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "same-origin")
    return response


class LoginRequired(Exception):
    pass


@app.exception_handler(LoginRequired)
async def _login_required(request: Request, exc: LoginRequired):
    nxt = request.url.path if request.method == "GET" else "/"
    return _redirect("/login?" + urlencode({"next": nxt}))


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


@app.exception_handler(VerificationRequired)
async def _verification_required(request: Request, exc: VerificationRequired):
    return _redirect("/?" + urlencode({"error": "Confirm your email address first: use the link we emailed you."}))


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
    return templates.TemplateResponse(request, name, ctx, status_code=status_code)


def _own_profile(pid: int, user: dict) -> dict:
    p = db.get_profile(pid)
    if not p or p["user_id"] != user["id"]:
        raise HTTPException(404, "Profile not found")  # same answer whether it exists or not
    return p


def _back(pid: int, anchor: str, **params: str) -> RedirectResponse:
    qs = ("?" + urlencode(params)) if params else ""
    return _redirect(f"/profiles/{pid}{qs}#{anchor}")


# ------------------------------------------------------------------ accounts

@app.get("/signup", response_class=HTMLResponse)
def signup_page(request: Request, next: str = "/"):
    if current_user(request):
        return _redirect(_safe_next(next))
    return _render(request, "signup.html", {"next": _safe_next(next)})


@app.post("/signup")
def signup(request: Request, email: str = Form(""), password: str = Form(""), next: str = Form("/")):
    ip = _client_ip(request)
    ctx = {"email": email, "next": _safe_next(next)}
    if auth.signup_limiter.blocked(ip):
        return _render(request, "signup.html", {**ctx, "error": "Too many sign-ups from here. Try again later."}, 429)
    try:
        user = auth.register(email, password)
    except auth.AuthError as e:
        return _render(request, "signup.html", {**ctx, "error": str(e)}, 400)
    auth.signup_limiter.hit(ip)
    if auth.verification_required():
        try:
            auth.send_verification(user, user["email"], for_signup=True)
        except auth.AuthError:
            log.exception("sign-up confirmation email failed")  # the banner offers a resend
    resp = _redirect(_safe_next(next))
    _set_session_cookie(resp, auth.start_session(user["id"]))
    return resp


@app.get("/login", response_class=HTMLResponse)
def login_page(request: Request, next: str = "/", notice: str | None = None):
    if current_user(request):
        return _redirect(_safe_next(next))
    return _render(request, "login.html", {"next": _safe_next(next), "notice": notice})


@app.post("/login")
def login(request: Request, email: str = Form(""), password: str = Form(""), next: str = Form("/")):
    ip, key = _client_ip(request), "email:" + auth.normalize_email(email)
    ctx = {"email": email, "next": _safe_next(next)}
    if auth.login_limiter.blocked(ip, key):
        return _render(request, "login.html",
                       {**ctx, "error": "Too many failed attempts. Wait 15 minutes, or reset your password."}, 429)
    user = auth.authenticate(email, password)
    if not user:
        auth.login_limiter.hit(ip, key)
        return _render(request, "login.html", {**ctx, "error": "Wrong email or password."}, 400)
    auth.login_limiter.clear(key)
    resp = _redirect(_safe_next(next))
    _set_session_cookie(resp, auth.start_session(user["id"]))
    return resp


@app.post("/logout")
def logout(request: Request):
    auth.end_session(request.cookies.get(auth.SESSION_COOKIE))
    resp = _redirect("/login")
    resp.delete_cookie(auth.SESSION_COOKIE, path="/")
    return resp


@app.get("/forgot", response_class=HTMLResponse)
def forgot_page(request: Request):
    return _render(request, "forgot.html", {"email_configured": notifier.is_configured()})


@app.post("/forgot")
def forgot(request: Request, email: str = Form("")):
    email_n = auth.normalize_email(email)
    ctx = {"email_configured": notifier.is_configured(), "email": email}
    if not notifier.is_configured():
        return _render(request, "forgot.html", ctx, 503)
    ip = _client_ip(request)
    if auth.reset_limiter.blocked(ip, "email:" + email_n):
        return _render(request, "forgot.html", {**ctx, "error": "Too many reset requests. Try again later."}, 429)
    auth.reset_limiter.hit(ip, "email:" + email_n)
    user = db.get_user_by_email(email_n)
    if user:
        try:
            notifier.send_password_reset(user["email"], auth.create_reset_token(user["id"]), auth.RESET_MINUTES)
        except notifier.NotifyError:
            log.exception("password reset email failed")
    # Same answer whether or not the account exists.
    return _render(request, "forgot.html", {**ctx, "sent": True})


@app.get("/reset", response_class=HTMLResponse)
def reset_page(request: Request, token: str = ""):
    valid = auth.reset_user_id(token) is not None
    return _render(request, "reset.html", {"token": token, "valid": valid}, 200 if valid else 400)


@app.post("/reset")
def reset(request: Request, token: str = Form(""), password: str = Form("")):
    try:
        auth.reset_password(token, password)
    except auth.AuthError as e:
        return _render(request, "reset.html", {"token": token, "valid": auth.reset_user_id(token) is not None,
                                               "error": str(e)}, 400)
    resp = _redirect("/login?" + urlencode({"notice": "Password changed. Log in with your new password."}))
    resp.delete_cookie(auth.SESSION_COOKIE, path="/")
    return resp


@app.get("/verify", response_class=HTMLResponse)
def verify_page(request: Request, token: str = ""):
    # Confirm with a button (POST), not on page load: mail scanners open links automatically.
    v = auth.pending_verification(token)
    return _render(request, "verify.html", {"token": token, "v": v}, 200 if v else 400)


@app.post("/verify")
def verify(request: Request, token: str = Form("")):
    v = auth.confirm_verification(token)
    if not v:
        return _render(request, "verify.html", {"token": token, "v": None}, 400)
    return _render(request, "verify.html", {"confirmed": v["email"]})


@app.post("/verify/resend")
def resend_verification(request: Request, user: dict = Depends(require_user)):
    if auth.is_account_verified(user):
        return _redirect("/")
    try:
        auth.send_verification(user, user["email"], for_signup=True)
    except auth.AuthError as e:
        return _redirect("/?" + urlencode({"error": str(e)}))
    return _redirect("/?" + urlencode({"notice": f"We sent a new confirmation link to {user['email']}."}))


@app.get("/account", response_class=HTMLResponse)
def account_page(request: Request, notice: str | None = None, error: str | None = None,
                 user: dict = Depends(require_user)):
    return _render(request, "account.html", {"notice": notice, "error": error})


@app.post("/account/password")
def change_password(request: Request, current: str = Form(""), new: str = Form(""),
                    user: dict = Depends(require_user)):
    if not auth.verify_password(current, user["password_hash"]):
        return _redirect("/account?" + urlencode({"error": "Your current password is wrong."}))
    try:
        auth.check_new_password(new)
    except auth.AuthError as e:
        return _redirect("/account?" + urlencode({"error": str(e)}))
    db.set_password(user["id"], auth.hash_password(new))  # signs out all sessions...
    resp = _redirect("/account?" + urlencode({"notice": "Password changed. Other devices have been signed out."}))
    _set_session_cookie(resp, auth.start_session(user["id"]))  # ...so start a fresh one here
    return resp


@app.post("/account/signout-all")
def signout_all(request: Request, user: dict = Depends(require_user)):
    db.delete_user_sessions(user["id"])
    resp = _redirect("/login?" + urlencode({"notice": "Signed out on all devices."}))
    resp.delete_cookie(auth.SESSION_COOKIE, path="/")
    return resp


@app.post("/account/delete")
def delete_account(request: Request, password: str = Form(""), user: dict = Depends(require_user)):
    if not auth.verify_password(password, user["password_hash"]):
        return _redirect("/account?" + urlencode({"error": "Wrong password; account not deleted."}))
    db.delete_user(user["id"])  # cascades to sessions, profiles, schedules, runs and jobs
    resp = _redirect("/login?" + urlencode({"notice": "Your account and all its data have been deleted."}))
    resp.delete_cookie(auth.SESSION_COOKIE, path="/")
    return resp


# ------------------------------------------------------------------ profiles

@app.get("/", response_class=HTMLResponse)
def index(request: Request, notice: str | None = None, error: str | None = None):
    user = current_user(request)
    if not user:
        return _render(request, "landing.html")
    return _render(request, "index.html", {"profiles": db.list_profiles(user["id"]), "notice": notice, "error": error})


@app.post("/profiles")
def upload_cv(request: Request, cv: UploadFile = File(...), name: str = Form(""),
              user: dict = Depends(require_verified)):
    data = cv.file.read(10 * 1024 * 1024 + 1)
    try:
        text = extract_text(cv.filename or "", data)
        profile = ai.extract_profile(text)
    except (CVError, ai.AIError) as e:
        return _render(request, "index.html", {"profiles": db.list_profiles(user["id"]), "error": str(e)}, 400)
    display = name.strip() or profile.get("full_name") or (cv.filename or "My profile")
    pid = db.create_profile(user["id"], display[:120], cv.filename or "", text, profile)
    # Sensible defaults for the search, taken from the CV.
    sched = db.get_schedule(pid)
    sched["location"] = (profile.get("locations") or [""])[0]
    db.save_schedule(pid, sched, None)
    db.save_notifications(pid, False, user["email"])
    return _redirect(f"/profiles/{pid}?welcome=1")


@app.get("/profiles/{pid}", response_class=HTMLResponse)
def profile_page(
    request: Request, pid: int, status: str | None = None, welcome: int = 0,
    notice: str | None = None, error: str | None = None, user: dict = Depends(require_user),
):
    p = _own_profile(pid, user)
    if status not in JOB_STATUSES:
        status = None
    runs = db.list_runs(pid)
    return _render(request, "profile.html", {
        "p": p,
        "prof": p["profile"],
        "sched": db.get_schedule(pid),
        "runs": runs,
        "running": any(r["status"] == "running" for r in runs),
        "jobs": db.list_jobs(pid, status),
        "status": status,
        "statuses": JOB_STATUSES,
        "weekdays": WEEKDAYS,
        "list_fields": LIST_FIELDS,
        "welcome": welcome,
        "notice": notice,
        "error": error,
        "email_configured": notifier.is_configured(),
        "notify_verified": db.is_email_verified(user["id"], db.get_schedule(pid)["notify_email"]),
    })


@app.post("/profiles/{pid}/skills")
async def update_skills(request: Request, pid: int, user: dict = Depends(require_user)):
    p = _own_profile(pid, user)
    form = await request.form()
    prof = dict(p["profile"])
    for field in LIST_FIELDS:
        if field in form:
            items = [s.strip() for s in re.split(r"[,\n]", str(form[field])) if s.strip()]
            prof[field] = list(dict.fromkeys(items))[:60]
    for field in ("headline", "summary", "seniority"):
        if field in form:
            prof[field] = str(form[field]).strip()[:2000]
    if "years_experience" in form:
        try:
            prof["years_experience"] = max(0, min(60, int(str(form["years_experience"]))))
        except ValueError:
            pass
    db.update_profile_data(pid, prof)
    return _redirect(f"/profiles/{pid}#profile")


@app.post("/profiles/{pid}/schedule")
def update_schedule(
    pid: int,
    enabled: str = Form(""),
    frequency: str = Form("daily"),
    run_time: str = Form("08:00"),
    weekday: int = Form(0),
    location: str = Form(""),
    remote: str = Form("any"),
    keywords: str = Form(""),
    sites: str = Form(""),
    min_score: int = Form(50),
    user: dict = Depends(require_user),
):
    _own_profile(pid, user)
    if frequency not in scheduler.FREQUENCIES:
        raise HTTPException(400, "Bad frequency")
    if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", run_time):
        raise HTTPException(400, "Time must be HH:MM")
    if remote not in ("any", "remote", "hybrid", "onsite"):
        raise HTTPException(400, "Bad work mode")
    values = {
        "enabled": 1 if enabled else 0,
        "frequency": frequency,
        "run_time": run_time,
        "weekday": max(0, min(6, weekday)),
        "location": location.strip()[:200],
        "remote": remote,
        "keywords": keywords.strip()[:500],
        "sites": ", ".join(ai.parse_sites(sites)),
        "min_score": max(0, min(100, min_score)),
    }
    nxt = scheduler.next_run(frequency, run_time, values["weekday"]).isoformat() if values["enabled"] else None
    db.save_schedule(pid, values, nxt)
    return _redirect(f"/profiles/{pid}#schedule")


@app.post("/profiles/{pid}/notifications")
def update_notifications(pid: int, notify_email: str = Form(""), notify_enabled: str = Form(""),
                         user: dict = Depends(require_user)):
    _own_profile(pid, user)
    email = notify_email.strip()
    if email and not notifier.valid_email(email):
        return _back(pid, "notify", error="That email address doesn't look valid.")
    if notify_enabled and not email:
        return _back(pid, "notify", error="Enter an email address to turn on notifications.")
    db.save_notifications(pid, bool(notify_enabled), email)
    if email and not db.is_email_verified(user["id"], email) and notifier.is_configured():
        try:
            auth.send_verification(user, email)
        except auth.AuthError as e:
            return _back(pid, "notify", error=f"Settings saved, but: {e}")
        return _back(pid, "notify", notice=f"Saved. We sent a confirmation link to {email}; "
                                           "alerts start once it's confirmed.")
    return _back(pid, "notify", notice="Notification settings saved.")


@app.post("/profiles/{pid}/notifications/resend")
def resend_notify_verification(pid: int, user: dict = Depends(require_user)):
    _own_profile(pid, user)
    email = db.get_schedule(pid)["notify_email"]
    if not email or db.is_email_verified(user["id"], email):
        return _back(pid, "notify")
    try:
        auth.send_verification(user, email)
    except auth.AuthError as e:
        return _back(pid, "notify", error=str(e))
    return _back(pid, "notify", notice=f"We sent a new confirmation link to {email}.")


@app.post("/profiles/{pid}/notifications/test")
def test_notification(pid: int, user: dict = Depends(require_user)):
    _own_profile(pid, user)
    try:
        notifier.send_test(pid)
    except notifier.NotifyError as e:
        return _back(pid, "notify", error=str(e))
    return _back(pid, "notify", notice="Test email sent.")


@app.post("/profiles/{pid}/search")
def search_now(pid: int, user: dict = Depends(require_verified)):
    _own_profile(pid, user)
    scheduler.run_search_async(pid, "manual")
    return _redirect(f"/profiles/{pid}#jobs")


@app.post("/profiles/{pid}/jobs/{job_id}/status")
def job_status(pid: int, job_id: int, status: str = Form(...), back: str = Form(""),
               user: dict = Depends(require_user)):
    _own_profile(pid, user)
    if status not in JOB_STATUSES:
        raise HTTPException(400, "Bad status")
    db.set_job_status(pid, job_id, status)
    qs = f"?status={back}" if back in JOB_STATUSES else ""
    return _redirect(f"/profiles/{pid}{qs}#jobs")


@app.post("/profiles/{pid}/delete")
def delete(pid: int, user: dict = Depends(require_user)):
    _own_profile(pid, user)
    db.delete_profile(pid)
    return _redirect("/")
