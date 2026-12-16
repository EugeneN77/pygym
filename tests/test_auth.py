"""Accounts, sessions, ownership and the security guards around them."""

import re
import sqlite3

import pytest
from fastapi.testclient import TestClient

from jobfinder import auth, db, notifier
from jobfinder.app import app
from tests.test_app import CV, client, fake, signup, upload  # noqa: F401  (pytest fixtures)
from tests.test_notifications import FIRST_RELEASE_SCHEMA, smtp  # noqa: F401

PW = "correct horse battery"


@pytest.fixture()
def anon():
    auth.login_limiter.reset_all(); auth.signup_limiter.reset_all(); auth.reset_limiter.reset_all()
    with TestClient(app) as c:
        yield c


def test_password_hashing():
    h = auth.hash_password("s3cret-passphrase")
    assert h.startswith("scrypt$") and "s3cret" not in h
    assert auth.verify_password("s3cret-passphrase", h)
    assert not auth.verify_password("wrong", h)
    assert not auth.verify_password("x", "garbage")
    assert auth.hash_password("same") != auth.hash_password("same")  # salted


def test_pages_require_login(anon):
    assert "I'm looking for a job" in anon.get("/").text
    for path in ("/profiles/1", "/account"):
        r = anon.get(path, follow_redirects=False)
        assert r.status_code == 303 and r.headers["location"].startswith("/login?next=")
    r = anon.post("/profiles/1/search", follow_redirects=False)
    assert r.headers["location"].startswith("/login")


def test_signup_login_logout(anon, fake):
    email = signup(anon, "Ada@Example.com")
    assert anon.cookies.get(auth.SESSION_COOKIE)
    assert "ada@example.com" in anon.get("/").text  # stored lower-case, shown in header
    anon.post("/logout")
    assert anon.get("/account", follow_redirects=False).status_code == 303
    r = anon.post("/login", data={"email": "ADA@example.com", "password": PW, "next": "/account"}, follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/account"
    assert "member since" in anon.get("/account").text


def test_signup_validation(anon):
    assert "at least 10" in anon.post("/signup", data={"email": "a@b.co", "password": "short", "role": "seeker"}).text
    assert "valid email" in anon.post("/signup", data={"email": "nope", "password": PW, "role": "seeker"}).text
    signup(anon, "dup@example.com")
    anon.post("/logout")
    assert "already exists" in anon.post("/signup", data={"email": "DUP@example.com", "password": PW, "role": "seeker"}).text


def test_wrong_password_and_rate_limit(anon):
    signup(anon, "rl@example.com"); anon.post("/logout")
    r = anon.post("/login", data={"email": "rl@example.com", "password": "wrong password"})
    assert r.status_code == 400 and "Wrong email or password" in r.text
    # Unknown email gives the exact same message.
    assert "Wrong email or password" in anon.post("/login", data={"email": "who@example.com", "password": PW}).text
    for _ in range(8):
        anon.post("/login", data={"email": "rl@example.com", "password": "wrong password"})
    r = anon.post("/login", data={"email": "rl@example.com", "password": PW})
    assert r.status_code == 429 and "Too many" in r.text


def test_open_redirect_blocked(anon):
    signup(anon, "redir@example.com"); anon.post("/logout")
    for evil in ("https://evil.com", "//evil.com", "/\\evil.com"):
        r = anon.post("/login", data={"email": "redir@example.com", "password": PW, "next": evil}, follow_redirects=False)
        assert r.headers["location"] == "/"


def test_users_cannot_see_each_others_profiles(fake):
    with TestClient(app) as alice, TestClient(app) as bob:
        signup(alice); signup(bob)
        pid = upload(alice)
        assert alice.get(f"/profiles/{pid}").status_code == 200
        assert bob.get(f"/profiles/{pid}").status_code == 404
        for path in ("search", "delete", "skills", "schedule", "notifications", "notifications/test"):
            assert bob.post(f"/profiles/{pid}/{path}", data={"notify_email": "b@b.co"}).status_code == 404, path
        assert bob.post(f"/profiles/{pid}/jobs/1/status", data={"status": "dismissed"}).status_code == 404
        assert f"/profiles/{pid}" not in bob.get("/").text
        assert db.get_profile(pid) is not None


def test_cross_site_posts_blocked(client):
    r = client.post("/account/signout-all", headers={"Origin": "https://evil.example"})
    assert r.status_code == 403
    r = client.post("/account/signout-all", headers={"Referer": "https://evil.example/page"})
    assert r.status_code == 403
    assert client.get("/account").status_code == 200  # still signed in
    r = client.post("/logout", headers={"Origin": "http://testserver"}, follow_redirects=False)
    assert r.status_code == 303


def test_change_password_signs_out_other_devices(fake):
    with TestClient(app) as a, TestClient(app) as b:
        email = signup(a)
        b.post("/login", data={"email": email, "password": PW})
        assert b.get("/account").status_code == 200
        r = a.post("/account/password", data={"current": "nope", "new": "another long password"})
        assert "current password is wrong" in r.text
        r = a.post("/account/password", data={"current": PW, "new": "another long password"})
        assert "Password changed" in r.text
        assert a.get("/account").status_code == 200  # this device stays signed in
        assert b.get("/account", follow_redirects=False).status_code == 303  # other device signed out
        assert auth.authenticate(email, "another long password")


def test_password_reset_flow(anon, smtp):
    signup(anon, "reset@example.com"); anon.post("/logout")
    r = anon.post("/forgot", data={"email": "reset@example.com"})
    assert "If an account exists" in r.text
    # Unknown address: same response, no email.
    assert "If an account exists" in anon.post("/forgot", data={"email": "ghost@example.com"}).text
    resets = [m for m in smtp.sent if "Reset" in m["Subject"]]
    assert len(resets) == 1
    body = resets[0].get_body(("plain",)).get_content()
    token = re.search(r"/reset\?token=([\w-]+)", body).group(1)
    assert anon.get(f"/reset?token={token}").status_code == 200
    r = anon.post("/reset", data={"token": token, "password": "brand new password"}, follow_redirects=False)
    assert r.status_code == 303
    assert auth.authenticate("reset@example.com", "brand new password")
    # Token works only once.
    assert anon.get(f"/reset?token={token}").status_code == 400
    assert "invalid or has expired" in anon.post("/reset", data={"token": token, "password": "x" * 12}).text


def test_forgot_without_email_configured(anon, monkeypatch):
    monkeypatch.delenv("SMTP_HOST", raising=False)
    assert "isn't available" in anon.get("/forgot").text


def test_delete_account_removes_everything(client, fake):
    pid = upload(client)
    uid = db.get_profile(pid)["user_id"]
    assert "Wrong password" in client.post("/account/delete", data={"password": "nope"}).text
    client.post("/account/delete", data={"password": PW})
    assert db.get_user(uid) is None and db.get_profile(pid) is None
    assert client.get("/account", follow_redirects=False).status_code == 303


def test_notifications_default_to_account_email(client, fake):
    pid = upload(client)
    user = db.get_user(db.get_profile(pid)["user_id"])
    assert db.get_schedule(pid)["notify_email"] == user["email"]


def test_session_cookie_flags(anon, monkeypatch):
    monkeypatch.setenv("APP_BASE_URL", "https://jobs.example")
    r = anon.post("/signup", data={"email": "cookie@example.com", "password": PW, "role": "seeker"},
                  headers={"Origin": "https://jobs.example"}, follow_redirects=False)
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "secure" in cookie


def test_first_account_claims_old_profiles(tmp_path, monkeypatch):
    path = tmp_path / "old.db"
    old = sqlite3.connect(path)
    old.executescript(FIRST_RELEASE_SCHEMA)
    old.execute("INSERT INTO profiles (name, cv_text, profile_json, created_at) VALUES ('Old', 'cv', '{}', 'x')")
    old.execute("INSERT INTO schedules (profile_id) VALUES (1)")
    old.commit(); old.close()
    monkeypatch.setattr(db, "DB_PATH", str(path))
    db.init_db()
    first = db.create_user("first@example.com", "h")
    second = db.create_user("second@example.com", "h")
    assert [p["name"] for p in db.list_profiles(first)] == ["Old"]
    assert db.list_profiles(second) == []
