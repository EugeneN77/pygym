"""Job ad moderation: the automatic check, moderators' decisions, user reports and the limits around them."""

import pytest
from fastapi.testclient import TestClient

from jobfinder import admin, auth, db, moderation
from jobfinder.app import app
from tests.test_app import fake, mark_verified, signup  # noqa: F401
from tests.test_notifications import smtp  # noqa: F401
from tests.test_recruiters import AD, post_ad, setup_company

BAD = {"description": "Great pay! Message us on WhatsApp to apply, no interview needed. Start this week."}


@pytest.fixture(autouse=True)
def _limits(fake):
    for lim in (auth.login_limiter, auth.signup_limiter, auth.reset_limiter, auth.verify_limiter):
        lim.reset_all()


@pytest.fixture()
def users():
    """A recruiter with a company, a moderator and three job seekers, each with their own browser."""
    made = []

    def make(role, is_admin=False):
        c = TestClient(app, base_url="https://testserver")
        c.__enter__()
        c.email = signup(c, role=role)
        mark_verified(c.email)
        c.uid = db.get_user_by_email(c.email)["id"]
        if is_admin:
            assert admin.main(["grant", c.email]) == 0
        made.append(c)
        return c

    yield make
    for c in made:
        c.__exit__(None, None, None)


@pytest.fixture()
def recruiter(users):
    c = users("recruiter")
    setup_company(c)
    return c


@pytest.fixture()
def mod(users):
    return users("seeker", is_admin=True)


def on_board(c, title):
    return title in c.get("/jobs").text


def test_clean_ad_goes_live_after_the_automatic_check(recruiter, fake):
    ad_id = post_ad(recruiter)
    ad = db.get_ad(ad_id)
    assert ad["review"] == "approved" and ad["live"] and ad["ai_check"]["decision"] == "approve"
    assert ad["reviewed_by"] is None  # approved automatically
    assert on_board(recruiter, AD["title"])
    assert "Live" in recruiter.get(f"/recruiter/ads/{ad_id}").text
    assert any(c["output_config"]["format"]["schema"] is not None for c in fake.calls)


def test_flagged_ad_waits_for_a_moderator(recruiter, users):
    ad_id = post_ad(recruiter, title="Easy money job", **BAD)
    ad = db.get_ad(ad_id)
    assert ad["review"] == "pending" and not ad["live"]
    assert ad["ai_check"]["concerns"][0]["category"] == "off_platform_lure"
    assert not on_board(recruiter, "Easy money job")
    page = recruiter.get(f"/recruiter/ads/{ad_id}").text
    assert "In review" in page and "waiting for one of our moderators" in page
    # Nobody else can open it, applying is refused, and it isn't matched in searches.
    seeker = users("seeker")
    assert seeker.get(f"/jobs/{ad_id}").status_code == 404
    assert ad_id not in [a["id"] for a in db.open_ads()]
    # The owner can preview it.
    assert "This is a preview" in recruiter.get(f"/jobs/{ad_id}").text


def test_check_still_running_shows_checking_and_refreshes(recruiter, monkeypatch):
    monkeypatch.setattr(moderation, "check_ad_async", lambda ad_id: None)
    ad_id = post_ad(recruiter)
    page = recruiter.get(f"/recruiter/ads/{ad_id}").text
    assert "Checking…" in page and 'http-equiv="refresh"' in page


def test_failed_check_waits_for_a_moderator(recruiter, monkeypatch):
    def boom(ad, company):
        raise RuntimeError("API down")
    monkeypatch.setattr(moderation.ai, "moderate_ad", boom)
    ad_id = post_ad(recruiter)
    ad = db.get_ad(ad_id)
    assert ad["review"] == "pending" and ad["ai_check"]["error"] and "failed" in ad["ai_check"]["summary"]


def test_manual_mode_holds_every_ad(recruiter, monkeypatch):
    monkeypatch.setenv("MODERATION_MODE", "manual")
    ad_id = post_ad(recruiter)
    ad = db.get_ad(ad_id)
    assert ad["review"] == "pending" and ad["ai_check"]["decision"] == "approve"


def test_moderator_pages_are_hidden_from_everyone_else(recruiter, users):
    ad_id = post_ad(recruiter, **BAD)
    seeker = users("seeker")
    for c in (recruiter, seeker):
        assert c.get("/admin").status_code == 404
        assert c.get(f"/admin/ads/{ad_id}").status_code == 404
        assert c.post(f"/admin/ads/{ad_id}/approve").status_code == 404
        assert "/admin" not in c.get("/jobs").text
    assert db.get_ad(ad_id)["review"] == "pending"


def test_moderator_approves_and_recruiter_is_emailed(recruiter, mod, smtp):
    ad_id = post_ad(recruiter, title="Easy money job", **BAD)
    queue = mod.get("/admin").text
    assert "Easy money job" in queue and "Off-site contact" in queue
    assert 'Moderation <span class="pill new">1</span>' in queue
    assert "Asks applicants to move to WhatsApp." in mod.get(f"/admin/ads/{ad_id}").text
    r = mod.post(f"/admin/ads/{ad_id}/approve", follow_redirects=False)
    assert r.status_code == 303
    ad = db.get_ad(ad_id)
    assert ad["live"] and ad["reviewed_by"] == mod.uid
    assert on_board(mod, "Easy money job")
    assert smtp.sent[-1]["To"] == recruiter.email and "is live" in smtp.sent[-1]["Subject"]
    assert "Easy money job" in mod.get("/admin").text  # under recent decisions
    assert mod.email in mod.get("/admin").text


def test_reject_needs_a_reason_and_recruiter_can_fix_and_resubmit(recruiter, mod, smtp):
    ad_id = post_ad(recruiter, title="Easy money job", **BAD)
    r = mod.post(f"/admin/ads/{ad_id}/reject", data={"reason": ""}, follow_redirects=True)
    assert "Give the recruiter a reason" in r.text and db.get_ad(ad_id)["review"] == "pending"
    mod.post(f"/admin/ads/{ad_id}/reject", data={"reason": "Applications must go through JobFinder, not WhatsApp."})
    ad = db.get_ad(ad_id)
    assert ad["review"] == "rejected" and not ad["live"]
    mail = smtp.sent[-1]
    assert "wasn't approved" in mail["Subject"] and "not WhatsApp" in mail.get_body(("plain",)).get_content()
    page = recruiter.get(f"/recruiter/ads/{ad_id}").text
    assert "Not approved" in page and "not WhatsApp" in page
    # Closing and reopening doesn't get around it.
    recruiter.post(f"/recruiter/ads/{ad_id}/status", data={"status": "closed"})
    r = recruiter.post(f"/recruiter/ads/{ad_id}/status", data={"status": "open"}, follow_redirects=True)
    assert "wasn't approved" in r.text and not db.get_ad(ad_id)["live"]
    # Editing it sends it back for a check; a clean ad now goes live.
    recruiter.post(f"/recruiter/ads/{ad_id}/status", data={"status": "open"})
    recruiter.post(f"/recruiter/ads/{ad_id}/edit", data={**AD, "title": "Easy money job"})
    ad = db.get_ad(ad_id)
    assert ad["review"] == "approved" and ad["review_note"] == ""


def test_editing_a_live_ad_sends_it_back_for_review(recruiter):
    ad_id = post_ad(recruiter)
    assert db.get_ad(ad_id)["live"]
    r = recruiter.post(f"/recruiter/ads/{ad_id}/edit", data=AD, follow_redirects=True)
    assert "No changes to save." in r.text
    recruiter.post(f"/recruiter/ads/{ad_id}/edit", data={**AD, **BAD})
    ad = db.get_ad(ad_id)
    assert ad["review"] == "pending" and not ad["live"]


def test_stale_check_result_is_dropped(recruiter, monkeypatch):
    """If the recruiter edits while a check runs, the old result mustn't approve the new text."""
    monkeypatch.setattr(moderation, "check_ad_async", lambda ad_id: None)
    ad_id = post_ad(recruiter)
    real = moderation.ai.moderate_ad

    def slow_check(ad, company):
        result = real(ad, company)
        db.update_ad(ad_id, {**{k: db.get_ad(ad_id)[k] for k in db.AD_FIELDS}, **BAD})  # edited meanwhile
        return result
    monkeypatch.setattr(moderation.ai, "moderate_ad", slow_check)
    moderation.check_ad(ad_id)
    ad = db.get_ad(ad_id)
    assert ad["review"] == "pending" and ad["ai_check"] is None


def test_reports_hide_an_ad_until_a_moderator_looks(recruiter, mod, users):
    ad_id = post_ad(recruiter)
    seekers = [users("seeker") for _ in range(3)]
    page = seekers[0].get(f"/jobs/{ad_id}").text
    assert "Report this ad" in page
    assert "Report this ad" not in recruiter.get(f"/jobs/{ad_id}").text
    r = seekers[0].post(f"/jobs/{ad_id}/report", data={"reason": "nonsense"}, follow_redirects=True)
    assert "Choose what" in r.text
    r = recruiter.post(f"/jobs/{ad_id}/report", data={"reason": "scam"}, follow_redirects=True)
    assert "report your own ad" in r.text
    for s in seekers[:2]:
        s.post(f"/jobs/{ad_id}/report", data={"reason": "scam", "details": "Asked me to pay for training"})
    seekers[0].post(f"/jobs/{ad_id}/report", data={"reason": "scam"})  # a second report from the same person
    assert len(db.open_reports(ad_id)) == 2 and db.get_ad(ad_id)["live"]
    assert "2 reports" in mod.get("/admin").text  # live ads with reports show in the queue
    seekers[2].post(f"/jobs/{ad_id}/report", data={"reason": "misleading"})
    ad = db.get_ad(ad_id)
    assert not ad["live"] and ad["review"] == "pending"
    review = mod.get(f"/admin/ads/{ad_id}").text
    assert "Asked me to pay for training" in review and "Reports (3)" in review
    # The moderator decides the reports were wrong: the ad goes back up.
    mod.post(f"/admin/ads/{ad_id}/dismiss-reports")
    assert db.get_ad(ad_id)["live"] and db.open_reports(ad_id) == []


def test_approving_resolves_reports(recruiter, mod, users):
    ad_id = post_ad(recruiter)
    users("seeker").post(f"/jobs/{ad_id}/report", data={"reason": "spam"})
    mod.post(f"/admin/ads/{ad_id}/approve")
    assert db.open_reports(ad_id) == []
    assert "Easy" not in mod.get("/admin").text and "Nothing to review" in mod.get("/admin").text


def test_daily_posting_limit(recruiter, monkeypatch):
    monkeypatch.setattr(moderation, "MAX_ADS_PER_DAY", 2)
    post_ad(recruiter)
    post_ad(recruiter)
    r = recruiter.post("/recruiter/ads", data=AD)
    assert r.status_code == 400 and "up to 2 job ads a day" in r.text


def test_admin_cli(users, capsys):
    c = users("recruiter")
    assert admin.main(["grant", c.email]) == 0
    assert db.get_user(c.uid)["is_admin"]
    admin.main(["list"])
    assert c.email in capsys.readouterr().out
    assert admin.main(["revoke", c.email]) == 0
    assert not db.get_user(c.uid)["is_admin"]
    assert admin.main(["grant", "nobody@example.com"]) == 1


def test_closing_while_the_check_runs_doesnt_lose_the_result(recruiter, monkeypatch):
    monkeypatch.setattr(moderation, "check_ad_async", lambda ad_id: None)
    ad_id = post_ad(recruiter)
    recruiter.post(f"/recruiter/ads/{ad_id}/status", data={"status": "closed"})
    recruiter.post(f"/recruiter/ads/{ad_id}/status", data={"status": "open"})
    moderation.check_ad(ad_id)
    assert db.get_ad(ad_id)["live"]


def test_scheduler_restarts_checks_that_never_finished(recruiter, monkeypatch):
    from datetime import datetime, timedelta, timezone
    from jobfinder import scheduler
    monkeypatch.setattr(moderation, "check_ad_async", lambda ad_id: None)  # the check is lost
    ad_id = post_ad(recruiter)
    monkeypatch.setattr(moderation, "check_ad_async", moderation.check_ad)
    scheduler.tick()
    assert not db.get_ad(ad_id)["live"]  # too soon: it may still be running
    scheduler.tick(datetime.now(timezone.utc) + timedelta(minutes=3))
    assert db.get_ad(ad_id)["live"]
