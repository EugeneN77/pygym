"""Recruiter pages: company profile, job ads and applicants."""

from __future__ import annotations

import logging
import re
from urllib.parse import urlencode, urlsplit

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import HTMLResponse

from . import db, moderation
from .web import _redirect, _render, require_recruiter, require_verified_recruiter

log = logging.getLogger("jobfinder.recruiter")
router = APIRouter(prefix="/recruiter")

WORK_MODES = {"onsite": "On-site", "hybrid": "Hybrid", "remote": "Remote"}
EMPLOYMENT = {"full_time": "Full-time", "part_time": "Part-time", "contract": "Contract",
              "temporary": "Temporary", "internship": "Internship"}
APPLICATION_STATUSES = ("new", "shortlisted", "rejected")


def _own_ad(ad_id: int, user: dict) -> dict:
    ad = db.get_ad(ad_id)
    if not ad or ad["recruiter_id"] != user["id"]:
        raise HTTPException(404, "Job ad not found")
    return ad


def _own_application(app_id: int, user: dict) -> dict:
    a = db.get_application(app_id)
    if not a or a["recruiter_id"] != user["id"]:
        raise HTTPException(404, "Application not found")
    return a


def _clean_website(url: str) -> str:
    url = url.strip()
    if not url:
        return ""
    if "://" not in url:
        url = "https://" + url
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or "." not in parts.netloc or len(url) > 200:
        raise ValueError("Enter a valid website address, like https://example.com.")
    return url


def parse_ad_form(form: dict) -> dict:
    """Validate the job-ad form. Raises ValueError with a message for the user."""
    title = form.get("title", "").strip()
    description = form.get("description", "").strip()
    if not 3 <= len(title) <= 120:
        raise ValueError("Give the job a title (3 to 120 characters).")
    if not 30 <= len(description) <= 10000:
        raise ValueError("Describe the job in at least 30 characters (up to 10,000).")
    work_mode = form.get("work_mode", "onsite")
    employment = form.get("employment", "full_time")
    if work_mode not in WORK_MODES or employment not in EMPLOYMENT:
        raise ValueError("Choose a work mode and employment type.")
    skills = [x.strip()[:50] for x in re.split(r"[,\n]", form.get("skills", "")) if x.strip()]
    return {
        "title": title,
        "location": form.get("location", "").strip()[:120],
        "work_mode": work_mode,
        "employment": employment,
        "salary": form.get("salary", "").strip()[:80],
        "description": description,
        "skills": list(dict.fromkeys(skills))[:30],
    }


# ------------------------------------------------------------------ dashboard & company

@router.get("", response_class=HTMLResponse)
def dashboard(request: Request, notice: str | None = None, error: str | None = None,
              user: dict = Depends(require_recruiter)):
    return _render(request, "recruiter/dashboard.html", {
        "company": db.get_company(user["id"]),
        "ads": db.recruiter_ads(user["id"]),
        "notice": notice, "error": error,
        "work_modes": WORK_MODES, "employment": EMPLOYMENT,
    })


@router.get("/company", response_class=HTMLResponse)
def company_page(request: Request, user: dict = Depends(require_recruiter)):
    return _render(request, "recruiter/company.html", {"company": db.get_company(user["id"]) or {}})


@router.post("/company")
def save_company(request: Request, name: str = Form(""), website: str = Form(""), location: str = Form(""),
                 about: str = Form(""), user: dict = Depends(require_recruiter)):
    values = {"name": name.strip(), "website": website, "location": location.strip(), "about": about.strip()}
    try:
        if not 2 <= len(values["name"]) <= 120:
            raise ValueError("Enter your company's name.")
        values["website"] = _clean_website(website)
        if len(values["about"]) > 3000 or len(values["location"]) > 120:
            raise ValueError("Keep the description under 3,000 characters.")
    except ValueError as e:
        return _render(request, "recruiter/company.html", {"company": values, "error": str(e)}, 400)
    db.save_company(user["id"], values["name"], values["website"], values["location"], values["about"])
    return _redirect("/recruiter?" + urlencode({"notice": "Company profile saved."}))


# ------------------------------------------------------------------ job ads

def _ad_form(request: Request, user: dict, ad: dict | None, values: dict | None = None,
             error: str | None = None, status_code: int = 200):
    return _render(request, "recruiter/ad_form.html", {
        "ad": ad, "v": values or ad or {"work_mode": "onsite", "employment": "full_time", "skills": []},
        "company": db.get_company(user["id"]), "error": error,
        "work_modes": WORK_MODES, "employment": EMPLOYMENT,
    }, status_code)


@router.get("/ads/new", response_class=HTMLResponse)
def new_ad_page(request: Request, user: dict = Depends(require_verified_recruiter)):
    if not db.get_company(user["id"]):
        return _redirect("/recruiter/company")
    return _ad_form(request, user, None)


@router.post("/ads")
async def create_ad(request: Request, user: dict = Depends(require_verified_recruiter)):
    if not db.get_company(user["id"]):
        return _redirect("/recruiter/company")
    form = {k: str(v) for k, v in (await request.form()).items()}
    try:
        values = parse_ad_form(form)
        if not moderation.can_post_more(user["id"]):
            raise ValueError(f"You can post up to {moderation.MAX_ADS_PER_DAY} job ads a day. Try again tomorrow.")
    except ValueError as e:
        return _ad_form(request, user, None, {**form, "skills": form.get("skills", "").split(",")}, str(e), 400)
    ad_id = db.create_ad(user["id"], values)
    log.info("recruiter %s posted ad %s", user["id"], ad_id)
    moderation.check_ad_async(ad_id)
    return _redirect(f"/recruiter/ads/{ad_id}")


@router.get("/ads/{ad_id}", response_class=HTMLResponse)
def ad_page(request: Request, ad_id: int, notice: str | None = None, user: dict = Depends(require_recruiter)):
    ad = _own_ad(ad_id, user)
    return _render(request, "recruiter/ad.html", {
        "ad": ad, "applications": db.ad_applications(ad_id), "notice": notice,
        "moderation_mode": moderation.mode(),
        "work_modes": WORK_MODES, "employment": EMPLOYMENT,
    })


@router.get("/ads/{ad_id}/edit", response_class=HTMLResponse)
def edit_ad_page(request: Request, ad_id: int, user: dict = Depends(require_recruiter)):
    return _ad_form(request, user, _own_ad(ad_id, user))


@router.post("/ads/{ad_id}/edit")
async def edit_ad(request: Request, ad_id: int, user: dict = Depends(require_verified_recruiter)):
    ad = _own_ad(ad_id, user)
    form = {k: str(v) for k, v in (await request.form()).items()}
    try:
        values = parse_ad_form(form)
    except ValueError as e:
        return _ad_form(request, user, ad, {**form, "skills": form.get("skills", "").split(",")}, str(e), 400)
    if all(ad[k] == values[k] for k in db.AD_FIELDS):
        return _redirect(f"/recruiter/ads/{ad_id}?" + urlencode({"notice": "No changes to save."}))
    db.update_ad(ad_id, values)  # edited ads are reviewed again
    moderation.check_ad_async(ad_id)
    return _redirect(f"/recruiter/ads/{ad_id}")


@router.post("/ads/{ad_id}/status")
def ad_status(ad_id: int, status: str = Form(...), user: dict = Depends(require_recruiter)):
    ad = _own_ad(ad_id, user)
    if status not in ("open", "closed"):
        raise HTTPException(400, "Bad status")
    if status == "open":
        require_verified_recruiter(user)  # re-opening publishes it again
        if ad["review"] == "rejected":
            return _redirect(f"/recruiter/ads/{ad_id}?" + urlencode(
                {"notice": "This ad wasn't approved. Edit it to fix the problem and it will be reviewed again."}))
    db.set_ad_status(ad_id, status)
    if status == "closed":
        msg = "Job ad closed: it's no longer on the job board."
    elif ad["review"] == "approved":
        msg = "Job ad reopened: it's back on the job board."
    else:
        msg = "Job ad reopened. It goes on the job board once it's approved."
    return _redirect(f"/recruiter/ads/{ad_id}?" + urlencode({"notice": msg}))


@router.post("/ads/{ad_id}/delete")
def delete_ad(ad_id: int, user: dict = Depends(require_recruiter)):
    _own_ad(ad_id, user)
    db.delete_ad(ad_id)
    return _redirect("/recruiter?" + urlencode({"notice": "Job ad and its applications deleted."}))


# ------------------------------------------------------------------ applicants

@router.get("/applications/{app_id}", response_class=HTMLResponse)
def application_page(request: Request, app_id: int, user: dict = Depends(require_recruiter)):
    a = _own_application(app_id, user)
    return _render(request, "recruiter/application.html", {"a": a, "statuses": APPLICATION_STATUSES})


@router.post("/applications/{app_id}/status")
def application_status(app_id: int, status: str = Form(...), back: str = Form(""),
                       user: dict = Depends(require_recruiter)):
    a = _own_application(app_id, user)
    if status not in APPLICATION_STATUSES:
        raise HTTPException(400, "Bad status")
    db.set_application_status(app_id, status)
    if back == "ad":
        return _redirect(f"/recruiter/ads/{a['ad_id']}#applicants")
    return _redirect(f"/recruiter/applications/{app_id}")
