"""Email verification for sign-up and notification addresses."""

import re
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from jobfinder import auth, db, scheduler
from jobfinder.app import app
from tests.test_app import client, fake, mark_verified, signup, upload  # noqa: F401
from tests.test_notifications import smtp  # noqa: F401

PW = "correct horse battery"


def https_client():
    # The smtp fixture sets an https APP_BASE_URL, so session cookies are Secure: browse over https.
    return TestClient(app, base_url="https://testserver")


def links(smtp, to=None):
    """Confirmation tokens emailed so far (optionally only those sent to `to`)."""
    out = []
    for m in smtp.sent:
        if "Confirm" in m["Subject"] and (to is None or m["To"] == to):
            out.append(re.search(r"/verify\?token=([\w-]+)", m.get_body(("plain",)).get_content()).group(1))
    return out


@pytest.fixture()
def fresh(smtp, fake):
    """A signed-up but unconfirmed user, with email configured on the server."""
    for lim in (auth.login_limiter, auth.signup_limiter, auth.reset_limiter, auth.verify_limiter):
        lim.reset_all()
    with https_client() as c:
        c.email = signup(c)
        yield c


def test_signup_sends_confirmation_and_gates_the_app(fresh, smtp):
    assert len(links(smtp, fresh.email)) == 1
    assert "for JobFinder" in smtp.sent[0]["Subject"]
    home = fresh.get("/").text
    assert "Confirm your email to start searching" in home
    r = fresh.post("/profiles", files={"cv": ("cv.txt", b"x" * 100, "text/plain")}, follow_redirects=False)
    assert r.status_code == 303 and "Confirm+your+email" in r.headers["location"]
    assert db.list_profiles(db.get_user_by_email(fresh.email)["id"]) == []


def test_link_opens_a_confirm_page_and_post_confirms(fresh, smtp):
    token = links(smtp)[0]
    page = fresh.get(f"/verify?token={token}")
    assert page.status_code == 200 and f"Confirm {fresh.email}" in page.text
    # Just opening the link (as mail scanners do) confirms nothing.
    assert not auth.is_account_verified(db.get_user_by_email(fresh.email))
    assert "Email confirmed" in fresh.post("/verify", data={"token": token}).text
    assert auth.is_account_verified(db.get_user_by_email(fresh.email))
    assert "Confirm your email to start" not in fresh.get("/").text
    upload(fresh)  # now allowed
    # Used links don't work again.
    assert fresh.post("/verify", data={"token": token}).status_code == 400


def test_confirming_works_without_being_logged_in(fresh, smtp):
    token = links(smtp)[0]
    with TestClient(app) as other_browser:
        assert "Email confirmed" in other_browser.post("/verify", data={"token": token}).text
    assert auth.is_account_verified(db.get_user_by_email(fresh.email))


def test_bad_and_expired_links(fresh, smtp):
    assert fresh.get("/verify?token=nope").status_code == 400
    token = links(smtp)[0]
    with db.connect() as c:
        c.execute("UPDATE email_verifications SET expires_at=?",
                  ((datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat(),))
    assert "invalid, has already been used, or has expired" in fresh.get(f"/verify?token={token}").text


def test_resend_is_rate_limited(fresh, smtp):
    for _ in range(3):
        assert "sent a new confirmation link" in fresh.post("/verify/resend").text
    assert "several confirmation emails" in fresh.post("/verify/resend").text  # 1 at sign-up + 3 resends = limit
    assert len(links(smtp)) == 4


def test_scheduled_search_skipped_for_unconfirmed_account(fresh):
    uid = db.get_user_by_email(fresh.email)["id"]
    pid = db.create_profile(uid, "Legacy", "", "cv", {})
    scheduler.run_search(pid, "schedule")
    assert db.list_runs(pid)[0]["error"] == "Confirm your email address to run searches"


def test_other_notification_address_must_be_confirmed(client, fake, smtp):
    pid = upload(client)
    r = client.post(f"/profiles/{pid}/notifications", data={"notify_email": "alerts@work.example", "notify_enabled": "1"})
    assert "We sent a confirmation link to alerts@work.example" in r.text
    assert "Waiting for alerts@work.example to be confirmed" in r.text
    assert "Confirm only if you want to receive them" in smtp.sent[-1].get_body(("plain",)).get_content()
    # Not confirmed: the search runs, but no alert goes out, and the test button refuses.
    scheduler.run_search(pid, "schedule")
    assert db.list_runs(pid)[0]["notify_status"] == "email not sent: address not confirmed yet"
    assert "Confirm this email address first" in client.post(f"/profiles/{pid}/notifications/test").text
    assert not [m for m in smtp.sent if "job match" in m["Subject"]]
    # The page says it's for alerts, not the account.
    token = links(smtp, "alerts@work.example")[0]
    assert "job-match alerts sent to" in client.get(f"/verify?token={token}").text
    client.post("/verify", data={"token": token})
    assert "is confirmed" in client.get(f"/profiles/{pid}").text
    # Queued matches go out once the address is confirmed.
    from jobfinder import notifier
    assert notifier.notify_new_matches(pid) == 1
    assert smtp.sent[-1]["To"] == "alerts@work.example"


def test_confirmation_is_per_account(fake, smtp):
    """Bob confirming an address doesn't let Alice send alerts to it, or the reverse."""
    with https_client() as alice, https_client() as bob:
        mark_verified(signup(alice)); bob_email = signup(bob); mark_verified(bob_email)
        pid = upload(alice)
        bob_uid = db.get_user_by_email(bob_email)
        alice.post(f"/profiles/{pid}/notifications", data={"notify_email": "shared@x.example", "notify_enabled": "1"})
        alice_uid = db.get_profile(pid)["user_id"]
        assert not db.is_email_verified(alice_uid, "shared@x.example")
        with db.connect() as c:
            c.execute("INSERT INTO verified_emails VALUES (?, 'shared@x.example', 'now')", (bob_uid["id"],))
        assert not db.is_email_verified(alice_uid, "shared@x.example")


def test_one_address_cant_be_flooded_from_many_accounts(fake, smtp):
    auth.verify_limiter.reset_all()
    victim = "victim@x.example"
    blocked = False
    auth.signup_limiter.reset_all()
    for i in range(6):
        with https_client() as c:
            mark_verified(signup(c))
            pid = upload(c)
            r = c.post(f"/profiles/{pid}/notifications", data={"notify_email": victim, "notify_enabled": "1"})
            blocked = blocked or "several confirmation emails" in r.text
    assert blocked
    assert len(links(smtp, victim)) == 4


def test_no_email_server_means_no_gate(client, fake, monkeypatch):
    monkeypatch.delenv("SMTP_HOST", raising=False)
    with TestClient(app) as c:
        signup(c)  # unconfirmed
        assert "Confirm your email" not in c.get("/").text
        upload(c)
