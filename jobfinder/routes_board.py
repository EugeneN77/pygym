"""The public job board (ads posted by recruiters), applying, and a seeker's applications."""

from __future__ import annotations

import logging
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import HTMLResponse

from . import auth, db, moderation, notifier
from .routes_recruiter import EMPLOYMENT, WORK_MODES
from .web import _redirect, _render, current_user, require_seeker, require_user, require_verified_seeker

log = logging.getLogger("jobfinder.board")
router = APIRouter()

SEEKER_STATUS_LABELS = {"new": "Sent", "shortlisted": "Shortlisted", "rejected": "Not selected"}


@router.get("/jobs", response_class=HTMLResponse)
def board(request: Request, q: str = "", location: str = "", mode: str = ""):
    if mode not in WORK_MODES:
        mode = ""
    q, location = q[:100], location[:100]
    return _render(request, "board.html", {
        "ads": db.open_ads(q, location, mode), "q": q, "location": location, "mode": mode,
        "work_modes": WORK_MODES, "employment": EMPLOYMENT,
    })


@router.get("/jobs/{ad_id}", response_class=HTMLResponse)
def ad_detail(request: Request, ad_id: int, notice: str | None = None, error: str | None = None):
    ad = db.get_ad(ad_id)
    user = current_user(request)
    is_owner = bool(ad and user and ad["recruiter_id"] == user["id"])
    is_admin = bool(user and user.get("is_admin"))
    if not ad or (not ad["live"] and not is_owner and not is_admin):
        raise HTTPException(404, "This job ad doesn't exist or has been closed.")
    ctx = {"ad": ad, "is_owner": is_owner, "notice": notice, "error": error,
           "work_modes": WORK_MODES, "employment": EMPLOYMENT, "profiles": [], "applied": False,
           "report_reasons": moderation.REPORT_REASONS}
    if user and user["role"] == "seeker":
        ctx["profiles"] = db.list_profiles(user["id"])
        ctx["applied"] = ad_id in db.applied_ad_ids(user["id"])
    return _render(request, "ad_detail.html", ctx)


@router.post("/jobs/{ad_id}/apply")
def apply(ad_id: int, profile_id: int = Form(...), note: str = Form(""),
          user: dict = Depends(require_verified_seeker)):
    ad = db.get_ad(ad_id)
    if not ad or not ad["live"]:
        raise HTTPException(404, "This job ad doesn't exist or has been closed.")
    profile = db.get_profile(profile_id)
    if not profile or profile["user_id"] != user["id"]:
        raise HTTPException(404, "Profile not found")
    app_id = db.create_application(ad_id, user["id"], profile, user["email"], note.strip()[:2000])
    if app_id is None:
        return _redirect(f"/jobs/{ad_id}?" + urlencode({"error": "You've already applied to this job."}))
    recruiter = db.get_user(ad["recruiter_id"])
    if recruiter and notifier.is_configured() and db.is_email_verified(recruiter["id"], recruiter["email"]):
        name = profile["profile"].get("full_name") or profile["name"]
        try:
            notifier.send_new_application(recruiter["email"], ad, name, app_id)
        except notifier.NotifyError:
            log.exception("could not email recruiter about application %s", app_id)
    return _redirect(f"/jobs/{ad_id}?" + urlencode({"notice": "Application sent. You can follow it under My applications."}))


@router.get("/applications", response_class=HTMLResponse)
def my_applications(request: Request, user: dict = Depends(require_seeker)):
    return _render(request, "applications.html", {
        "applications": db.seeker_applications(user["id"]), "labels": SEEKER_STATUS_LABELS,
    })


@router.post("/jobs/{ad_id}/report")
def report_ad(ad_id: int, reason: str = Form(""), details: str = Form(""), user: dict = Depends(require_user)):
    ad = db.get_ad(ad_id)
    if not ad or not ad["live"]:
        raise HTTPException(404, "This job ad doesn't exist or has been closed.")
    back = f"/jobs/{ad_id}?"
    if not auth.can_use_app(user):
        return _redirect(back + urlencode({"error": "Confirm your email address before reporting ads."}))
    if ad["recruiter_id"] == user["id"]:
        return _redirect(back + urlencode({"error": "You can't report your own ad."}))
    if reason not in moderation.REPORT_REASONS:
        return _redirect(back + urlencode({"error": "Choose what's wrong with the ad."}))
    if not moderation.report(ad, user, reason, details.strip()[:1000]):
        return _redirect(back + urlencode({"notice": "You've already reported this ad. Our moderators will look at it."}))
    return _redirect(back + urlencode({"notice": "Thanks. Our moderators will review this ad."}))
