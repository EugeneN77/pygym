"""JobFinder web app: upload a CV, review extracted skills, schedule AI job searches."""

from __future__ import annotations

import logging
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlencode

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

from . import ai, db, notifier, scheduler
from .cv_parser import CVError, extract_text

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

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


def _redirect(url: str) -> RedirectResponse:
    return RedirectResponse(url, status_code=303)


def _profile_or_404(pid: int) -> dict:
    p = db.get_profile(pid)
    if not p:
        raise HTTPException(404, "Profile not found")
    return p


@app.get("/", response_class=HTMLResponse)
def index(request: Request, error: str | None = None):
    return templates.TemplateResponse(request, "index.html", {"profiles": db.list_profiles(), "error": error})


@app.post("/profiles")
def upload_cv(request: Request, cv: UploadFile = File(...), name: str = Form("")):
    data = cv.file.read(10 * 1024 * 1024 + 1)
    try:
        text = extract_text(cv.filename or "", data)
        profile = ai.extract_profile(text)
    except (CVError, ai.AIError) as e:
        return templates.TemplateResponse(
            request, "index.html", {"profiles": db.list_profiles(), "error": str(e)}, status_code=400
        )
    display = name.strip() or profile.get("full_name") or (cv.filename or "My profile")
    pid = db.create_profile(display[:120], cv.filename or "", text, profile)
    # Sensible defaults for the search, taken from the CV.
    sched = db.get_schedule(pid)
    sched["location"] = (profile.get("locations") or [""])[0]
    db.save_schedule(pid, sched, None)
    return _redirect(f"/profiles/{pid}?welcome=1")


@app.get("/profiles/{pid}", response_class=HTMLResponse)
def profile_page(
    request: Request, pid: int, status: str | None = None, welcome: int = 0,
    notice: str | None = None, error: str | None = None,
):
    p = _profile_or_404(pid)
    if status not in JOB_STATUSES:
        status = None
    runs = db.list_runs(pid)
    return templates.TemplateResponse(
        request,
        "profile.html",
        {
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
        },
    )


@app.post("/profiles/{pid}/skills")
async def update_skills(request: Request, pid: int):
    p = _profile_or_404(pid)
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
):
    _profile_or_404(pid)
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
def update_notifications(pid: int, notify_email: str = Form(""), notify_enabled: str = Form("")):
    _profile_or_404(pid)
    email = notify_email.strip()
    if email and not notifier.valid_email(email):
        return _redirect(f"/profiles/{pid}?" + urlencode({"error": "That email address doesn't look valid."}) + "#notify")
    if notify_enabled and not email:
        return _redirect(f"/profiles/{pid}?" + urlencode({"error": "Enter an email address to turn on notifications."}) + "#notify")
    db.save_notifications(pid, bool(notify_enabled), email)
    return _redirect(f"/profiles/{pid}?" + urlencode({"notice": "Notification settings saved."}) + "#notify")


@app.post("/profiles/{pid}/notifications/test")
def test_notification(pid: int):
    _profile_or_404(pid)
    try:
        notifier.send_test(pid)
    except notifier.NotifyError as e:
        return _redirect(f"/profiles/{pid}?" + urlencode({"error": str(e)}) + "#notify")
    return _redirect(f"/profiles/{pid}?" + urlencode({"notice": "Test email sent."}) + "#notify")


@app.post("/profiles/{pid}/search")
def search_now(pid: int):
    _profile_or_404(pid)
    scheduler.run_search_async(pid, "manual")
    return _redirect(f"/profiles/{pid}#jobs")


@app.post("/profiles/{pid}/jobs/{job_id}/status")
def job_status(pid: int, job_id: int, status: str = Form(...), back: str = Form("")):
    if status not in JOB_STATUSES:
        raise HTTPException(400, "Bad status")
    db.set_job_status(pid, job_id, status)
    qs = f"?status={back}" if back in JOB_STATUSES else ""
    return _redirect(f"/profiles/{pid}{qs}#jobs")


@app.post("/profiles/{pid}/delete")
def delete(pid: int):
    db.delete_profile(pid)
    return _redirect("/")
