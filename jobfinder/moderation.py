"""Job ad moderation: automatic checks, the review decision, and user reports.

Every new or edited ad starts as 'pending' and is not on the job board. Claude checks it in the background:
- MODERATION_MODE=auto (default): ads Claude approves go live at once; flagged ones wait for a moderator.
- MODERATION_MODE=manual: every ad waits for a moderator; Claude's notes are shown to help them.
Claude never rejects: only a moderator can. If the check fails, the ad waits for a moderator.
"""

from __future__ import annotations

import logging
import os
import threading
from datetime import datetime, timedelta, timezone
from typing import Any

from . import ai, db, notifier

log = logging.getLogger("jobfinder.moderation")

REPORT_HIDE_THRESHOLD = 3       # open reports from different users that take a live ad off the board
MAX_ADS_PER_DAY = 20            # per recruiter
REPORT_REASONS = {
    "scam": "Scam or asks for money",
    "personal_data": "Asks for personal or bank details",
    "discrimination": "Discriminatory",
    "misleading": "Misleading or fake",
    "spam": "Spam or not a real job",
    "offensive": "Offensive",
    "other": "Something else",
}


def mode() -> str:
    return "manual" if os.environ.get("MODERATION_MODE", "auto").lower() == "manual" else "auto"


def check_ad(ad_id: int) -> None:
    """Run the automatic check on a pending ad, and approve it if allowed."""
    ad = db.get_ad(ad_id)
    if not ad or ad["review"] != "pending":
        return
    version = ad["updated_at"]  # if the recruiter edits again meanwhile, this result is stale and dropped
    try:
        check = ai.moderate_ad(ad, db.get_company(ad["recruiter_id"]))
    except Exception as e:  # any failure: leave it for a person
        log.exception("automatic check failed for ad %s", ad_id)
        check = {"decision": "flag", "severity": "none", "concerns": [],
                 "summary": f"Automatic check failed ({e.__class__.__name__}); please review by hand.", "error": True}
    if not db.save_ai_check(ad_id, check, version):
        return
    if check["decision"] == "approve" and mode() == "auto":
        db.decide_ad(ad_id, "approved", "", None, only_if_updated_at=version)
        log.info("ad %s approved automatically", ad_id)
    else:
        log.info("ad %s waiting for a moderator (%s)", ad_id, check.get("summary", ""))


_running: set[int] = set()
_running_lock = threading.Lock()


def check_ad_async(ad_id: int) -> None:
    with _running_lock:
        if ad_id in _running:
            return
        _running.add(ad_id)

    def run() -> None:
        try:
            check_ad(ad_id)
        finally:
            with _running_lock:
                _running.discard(ad_id)
    threading.Thread(target=run, daemon=True).start()


def recheck_stuck(now: datetime | None = None) -> list[int]:
    """Restart checks that never finished (e.g. the server restarted mid-check). Called by the scheduler."""
    before = ((now or datetime.now(timezone.utc)) - timedelta(minutes=2)).isoformat()
    ids = db.unchecked_ads(before)
    for ad_id in ids:
        check_ad_async(ad_id)
    return ids


def can_post_more(recruiter_id: int) -> bool:
    since = (datetime.now(timezone.utc) - timedelta(days=1)).replace(microsecond=0).isoformat()
    return db.ads_posted_since(recruiter_id, since) < MAX_ADS_PER_DAY


def decide(ad_id: int, approve: bool, moderator: dict[str, Any], reason: str = "") -> None:
    """A moderator's decision. The recruiter is emailed either way."""
    db.decide_ad(ad_id, "approved" if approve else "rejected", "" if approve else reason, moderator["id"])
    ad = db.get_ad(ad_id)
    recruiter = db.get_user(ad["recruiter_id"]) if ad else None
    if recruiter and notifier.is_configured() and db.is_email_verified(recruiter["id"], recruiter["email"]):
        try:
            notifier.send_ad_decision(recruiter["email"], ad, approve, reason)
        except notifier.NotifyError:
            log.exception("could not email recruiter about ad %s", ad_id)


def report(ad: dict[str, Any], reporter: dict[str, Any], reason: str, details: str) -> bool:
    """Record a report. Enough reports from different people take a live ad off the board."""
    if not db.add_report(ad["id"], reporter["id"], reason, details):
        return False
    if len(db.open_reports(ad["id"])) >= REPORT_HIDE_THRESHOLD and ad["review"] == "approved":
        db.hide_for_review(ad["id"], "Hidden after reports from users; waiting for a moderator.")
        log.info("ad %s hidden after %s reports", ad["id"], REPORT_HIDE_THRESHOLD)
    return True
