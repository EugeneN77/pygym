"""Email notification tests: a fake SMTP server captures messages."""

import sqlite3

import pytest

from jobfinder import db, notifier, scheduler
from tests.test_app import client, fake, upload  # noqa: F401  (pytest fixtures)


# The database schema exactly as shipped in the first release (before notifications).
FIRST_RELEASE_SCHEMA = """
CREATE TABLE IF NOT EXISTS profiles (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    cv_filename   TEXT,
    cv_text       TEXT NOT NULL,
    profile_json  TEXT NOT NULL,           -- skills, titles, seniority ... (see ai.PROFILE_SCHEMA)
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedules (
    profile_id    INTEGER PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    enabled       INTEGER NOT NULL DEFAULT 0,
    frequency     TEXT NOT NULL DEFAULT 'daily',   -- 'daily' | 'weekly' | 'every_12h'
    run_time      TEXT NOT NULL DEFAULT '08:00',   -- HH:MM, UTC
    weekday       INTEGER NOT NULL DEFAULT 0,      -- 0=Monday, used when weekly
    location      TEXT NOT NULL DEFAULT '',
    remote        TEXT NOT NULL DEFAULT 'any',     -- 'any' | 'remote' | 'onsite' | 'hybrid'
    keywords      TEXT NOT NULL DEFAULT '',        -- extra keywords / role hints
    sites         TEXT NOT NULL DEFAULT '',        -- comma separated domains to restrict to (optional)
    min_score     INTEGER NOT NULL DEFAULT 50,
    next_run_at   TEXT,
    last_run_at   TEXT
);

CREATE TABLE IF NOT EXISTS runs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    trigger       TEXT NOT NULL,                   -- 'manual' | 'schedule'
    status        TEXT NOT NULL,                   -- 'running' | 'done' | 'error'
    started_at    TEXT NOT NULL,
    finished_at   TEXT,
    n_new         INTEGER NOT NULL DEFAULT 0,
    error         TEXT
);

CREATE TABLE IF NOT EXISTS jobs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    run_id        INTEGER REFERENCES runs(id) ON DELETE SET NULL,
    url           TEXT NOT NULL,
    title         TEXT NOT NULL,
    company       TEXT NOT NULL DEFAULT '',
    location      TEXT NOT NULL DEFAULT '',
    source        TEXT NOT NULL DEFAULT '',
    summary       TEXT NOT NULL DEFAULT '',
    match_score   INTEGER NOT NULL DEFAULT 0,
    match_reason  TEXT NOT NULL DEFAULT '',
    matched_skills TEXT NOT NULL DEFAULT '[]',
    missing_skills TEXT NOT NULL DEFAULT '[]',
    status        TEXT NOT NULL DEFAULT 'new',     -- 'new' | 'saved' | 'applied' | 'dismissed'
    found_at      TEXT NOT NULL,
    UNIQUE (profile_id, url)
);
"""


class FakeSMTP:
    sent: list = []
    fail = False

    def __init__(self, host, port, timeout=None, **kw):
        self.host, self.port = host, port

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def starttls(self, context=None):
        pass

    def login(self, user, password):
        pass

    def send_message(self, msg):
        if FakeSMTP.fail:
            raise OSError("connection refused")
        FakeSMTP.sent.append(msg)


@pytest.fixture()
def smtp(monkeypatch):
    FakeSMTP.sent, FakeSMTP.fail = [], False
    monkeypatch.setattr(notifier.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setenv("SMTP_HOST", "smtp.test")
    monkeypatch.setenv("SMTP_FROM", "jobs@jobfinder.test")
    monkeypatch.setenv("APP_BASE_URL", "https://jobfinder.test/")
    return FakeSMTP


def enable(client, pid, email=None):
    """Turn on alerts, by default to the (confirmed) account address."""
    email = email or db.get_user(db.get_profile(pid)["user_id"])["email"]
    r = client.post(f"/profiles/{pid}/notifications", data={"notify_email": email, "notify_enabled": "1"},
                    follow_redirects=False)
    assert r.status_code == 303
    return r


def test_scheduled_run_emails_new_matches_once(client, fake, smtp):
    pid = upload(client)
    enable(client, pid)
    scheduler.run_search(pid, "schedule")
    assert len(smtp.sent) == 1
    msg = smtp.sent[0]
    assert msg["To"] == db.get_schedule(pid)["notify_email"]
    assert msg["Subject"].startswith("1 new job match for")
    body = msg.get_body(("plain",)).get_content()
    assert "Senior Backend Engineer" in body and "https://boards.greenhouse.io/acme/jobs/1" in body
    assert f"https://jobfinder.test/profiles/{pid}#jobs" in body
    assert db.list_runs(pid)[0]["notify_status"] == "emailed 1 job"
    # Next scheduled run finds nothing new: no second email.
    scheduler.run_search(pid, "schedule")
    assert len(smtp.sent) == 1


def test_manual_run_does_not_email(client, fake, smtp):
    pid = upload(client)
    enable(client, pid)
    scheduler.run_search(pid, "manual")
    assert smtp.sent == []
    assert db.unnotified_jobs(pid) == []


def test_disabled_notifications_send_nothing(client, fake, smtp):
    pid = upload(client)
    scheduler.run_search(pid, "schedule")
    assert smtp.sent == []


def test_failed_send_is_retried_next_time(client, fake, smtp):
    pid = upload(client)
    enable(client, pid)
    smtp.fail = True
    scheduler.run_search(pid, "schedule")
    assert db.list_runs(pid)[0]["notify_status"].startswith("email failed")
    assert len(db.unnotified_jobs(pid)) == 1
    smtp.fail = False
    assert notifier.notify_new_matches(pid) == 1
    assert len(smtp.sent) == 1 and db.unnotified_jobs(pid) == []


def test_enabling_skips_backlog(client, fake, smtp):
    pid = upload(client)
    db.save_notifications(pid, False, "ada@example.com")
    scheduler.run_search(pid, "schedule")  # notifications off: job stays un-emailed
    assert len(db.unnotified_jobs(pid)) == 1
    enable(client, pid)  # turning on should not email the old backlog
    assert db.unnotified_jobs(pid) == []


def test_invalid_email_rejected(client, fake, smtp):
    pid = upload(client)
    r = client.post(f"/profiles/{pid}/notifications", data={"notify_email": "a@b\r\nBcc: x@y.z", "notify_enabled": "1"})
    assert "doesn" in r.text and "t look valid" in r.text
    assert db.get_schedule(pid)["notify_enabled"] == 0


def test_test_email(client, fake, smtp):
    pid = upload(client)
    enable(client, pid)
    r = client.post(f"/profiles/{pid}/notifications/test")
    assert "Test email sent." in r.text
    assert smtp.sent[0]["Subject"].startswith("[Test]")


def test_not_configured(client, fake, smtp, monkeypatch):
    monkeypatch.delenv("SMTP_HOST")
    pid = upload(client)
    enable(client, pid)
    assert "Email isn" in client.get(f"/profiles/{pid}").text
    r = client.post(f"/profiles/{pid}/notifications/test")
    assert "not configured" in r.text


def test_html_is_escaped(smtp):
    job = dict(url="https://x.test/a?b=1&c=<2>", title="<script>alert(1)</script>", company="Evil & Co",
               location="", source="", match_score=80, match_reason="", matched_skills=["<b>"], missing_skills=[])
    msg = notifier.build_digest("Me", 1, "a@b.co", [job])
    html_part = msg.get_body(("html",)).get_content()
    assert "<script>" not in html_part and "&lt;script&gt;" in html_part and "Evil &amp; Co" in html_part


def test_old_database_is_migrated(tmp_path, monkeypatch):
    path = tmp_path / "old.db"
    old = sqlite3.connect(path)
    old.executescript(FIRST_RELEASE_SCHEMA)
    old.close()
    monkeypatch.setattr(db, "DB_PATH", str(path))
    db.init_db()
    con = sqlite3.connect(path)
    cols = {r[1] for r in con.execute("PRAGMA table_info(schedules)")}
    assert {"notify_enabled", "notify_email"} <= cols
    assert "notified_at" in {r[1] for r in con.execute("PRAGMA table_info(jobs)")}
