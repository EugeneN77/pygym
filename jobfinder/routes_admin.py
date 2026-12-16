"""Moderator pages: the review queue for job ads, and decisions on them."""

from __future__ import annotations

from urllib.parse import urlencode

from fastapi import APIRouter, Depends, Form, HTTPException, Request
from fastapi.responses import HTMLResponse

from . import ai, db, moderation
from .routes_recruiter import EMPLOYMENT, WORK_MODES
from .web import _redirect, _render, require_admin

router = APIRouter(prefix="/admin")

CATEGORY_LABELS = {
    "scam_or_fee": "Scam or fee", "sensitive_data": "Asks for sensitive data", "off_platform_lure": "Off-site contact",
    "discrimination": "Discrimination", "misleading": "Misleading", "illegal_or_unsafe": "Illegal or unsafe",
    "not_a_job": "Not a job", "offensive": "Offensive", "other": "Other",
}
assert set(CATEGORY_LABELS) == set(ai.MODERATION_CATEGORIES)


def _ad_or_404(ad_id: int) -> dict:
    ad = db.get_ad(ad_id)
    if not ad:
        raise HTTPException(404, "Job ad not found")
    return ad


@router.get("", response_class=HTMLResponse)
def queue(request: Request, notice: str | None = None, user: dict = Depends(require_admin)):
    return _render(request, "admin/queue.html", {
        "queue": db.moderation_queue(), "recent": db.recently_reviewed(), "notice": notice,
        "mode": moderation.mode(), "labels": CATEGORY_LABELS, "work_modes": WORK_MODES,
    })


@router.get("/ads/{ad_id}", response_class=HTMLResponse)
def review_page(request: Request, ad_id: int, error: str | None = None, user: dict = Depends(require_admin)):
    ad = _ad_or_404(ad_id)
    recruiter = db.get_user(ad["recruiter_id"])
    others = [a for a in db.recruiter_ads(ad["recruiter_id"]) if a["id"] != ad_id]
    return _render(request, "admin/ad.html", {
        "ad": ad, "recruiter": recruiter, "company": db.get_company(ad["recruiter_id"]),
        "reports": db.open_reports(ad_id), "other_ads": others, "error": error,
        "labels": CATEGORY_LABELS, "report_reasons": moderation.REPORT_REASONS,
        "work_modes": WORK_MODES, "employment": EMPLOYMENT,
    })


@router.post("/ads/{ad_id}/approve")
def approve(ad_id: int, user: dict = Depends(require_admin)):
    ad = _ad_or_404(ad_id)
    moderation.decide(ad_id, True, user)
    return _redirect("/admin?" + urlencode({"notice": f"Approved “{ad['title']}”."}))


@router.post("/ads/{ad_id}/reject")
def reject(ad_id: int, reason: str = Form(""), user: dict = Depends(require_admin)):
    ad = _ad_or_404(ad_id)
    reason = reason.strip()[:1000]
    if len(reason) < 5:
        return _redirect(f"/admin/ads/{ad_id}?" + urlencode(
            {"error": "Give the recruiter a reason, so they know what to fix."}))
    moderation.decide(ad_id, False, user, reason)
    return _redirect("/admin?" + urlencode({"notice": f"Rejected “{ad['title']}”. The recruiter has been told why."}))


@router.post("/ads/{ad_id}/dismiss-reports")
def dismiss_reports(ad_id: int, user: dict = Depends(require_admin)):
    ad = _ad_or_404(ad_id)
    db.dismiss_reports(ad_id)
    if ad["review"] == "pending" and ad["reviewed_at"]:
        # It was live and only hidden because of the reports: put it back.
        db.decide_ad(ad_id, "approved", "", user["id"])
    return _redirect("/admin?" + urlencode({"notice": f"Dismissed the reports on “{ad['title']}”."}))
