"""SQLite storage for users, sessions, profiles, search schedules, search runs and found jobs."""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator

DB_PATH = os.environ.get("JOBFINDER_DB", os.path.join(os.path.dirname(__file__), "..", "jobfinder.db"))

_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT NOT NULL UNIQUE,            -- stored lower-case
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'seeker',  -- 'seeker' | 'recruiter'; chosen at sign-up
    is_admin      INTEGER NOT NULL DEFAULT 0,      -- moderator; granted only from the server (python -m jobfinder.admin)
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash    TEXT PRIMARY KEY,                -- sha256 of the cookie value; the raw token is never stored
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at    TEXT NOT NULL,
    expires_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
    token_hash    TEXT PRIMARY KEY,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at    TEXT NOT NULL,
    used_at       TEXT
);

-- Addresses a user has proved they can receive mail at (their account email and any notification addresses).
CREATE TABLE IF NOT EXISTS verified_emails (
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email         TEXT NOT NULL,                   -- stored lower-case
    verified_at   TEXT NOT NULL,
    PRIMARY KEY (user_id, email)
);

CREATE TABLE IF NOT EXISTS email_verifications (
    token_hash    TEXT PRIMARY KEY,
    user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email         TEXT NOT NULL,
    created_at    TEXT NOT NULL,
    expires_at    TEXT NOT NULL,
    used_at       TEXT
);

-- Recruiter accounts: the company they hire for.
CREATE TABLE IF NOT EXISTS companies (
    user_id       INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    website       TEXT NOT NULL DEFAULT '',
    location      TEXT NOT NULL DEFAULT '',
    about         TEXT NOT NULL DEFAULT '',
    updated_at    TEXT NOT NULL
);

-- Job ads recruiters post on this site.
CREATE TABLE IF NOT EXISTS ads (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    recruiter_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title         TEXT NOT NULL,
    location      TEXT NOT NULL DEFAULT '',
    work_mode     TEXT NOT NULL DEFAULT 'onsite',  -- 'onsite' | 'hybrid' | 'remote'
    employment    TEXT NOT NULL DEFAULT 'full_time',
    salary        TEXT NOT NULL DEFAULT '',
    description   TEXT NOT NULL,
    skills        TEXT NOT NULL DEFAULT '[]',      -- JSON list
    status        TEXT NOT NULL DEFAULT 'open',    -- 'open' | 'closed': the recruiter's choice
    -- Moderation. An ad is live on the job board only when status='open' AND review='approved'.
    review        TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'approved' | 'rejected'
    review_note   TEXT NOT NULL DEFAULT '',        -- shown to the recruiter (e.g. the rejection reason)
    ai_check      TEXT,                            -- JSON from the automatic check, for moderators; NULL while running
    reviewed_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,  -- NULL when decided automatically
    reviewed_at   TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ad_reports (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id         INTEGER NOT NULL REFERENCES ads(id) ON DELETE CASCADE,
    reporter_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason        TEXT NOT NULL,
    details       TEXT NOT NULL DEFAULT '',
    created_at    TEXT NOT NULL,
    resolved_at   TEXT,
    UNIQUE (ad_id, reporter_id)
);

-- A seeker applying to an ad. The applicant's details are copied at the time of applying, so the
-- recruiter keeps what they were sent even if the seeker later edits or deletes their profile.
CREATE TABLE IF NOT EXISTS applications (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    ad_id         INTEGER NOT NULL REFERENCES ads(id) ON DELETE CASCADE,
    seeker_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    profile_id    INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
    name          TEXT NOT NULL,
    email         TEXT NOT NULL,
    headline      TEXT NOT NULL DEFAULT '',
    skills        TEXT NOT NULL DEFAULT '[]',
    cv_text       TEXT NOT NULL,
    note          TEXT NOT NULL DEFAULT '',
    status        TEXT NOT NULL DEFAULT 'new',     -- 'new' | 'shortlisted' | 'rejected'
    created_at    TEXT NOT NULL,
    UNIQUE (ad_id, seeker_id)
);

CREATE TABLE IF NOT EXISTS profiles (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER REFERENCES users(id) ON DELETE CASCADE,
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
    last_run_at   TEXT,
    notify_enabled INTEGER NOT NULL DEFAULT 0,
    notify_email  TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS runs (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    trigger       TEXT NOT NULL,                   -- 'manual' | 'schedule'
    status        TEXT NOT NULL,                   -- 'running' | 'done' | 'error'
    started_at    TEXT NOT NULL,
    finished_at   TEXT,
    n_new         INTEGER NOT NULL DEFAULT 0,
    error         TEXT,
    notify_status TEXT                             -- e.g. 'emailed 3 jobs' / 'email failed: ...'
);

-- Postings a search found but scored below the profile's minimum. Remembered so later searches don't
-- pay to find and score them again. Cleared when the profile or its minimum score changes.
CREATE TABLE IF NOT EXISTS skipped_jobs (
    profile_id    INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    url           TEXT NOT NULL,
    match_score   INTEGER NOT NULL,
    seen_at       TEXT NOT NULL,
    PRIMARY KEY (profile_id, url)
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
    notified_at   TEXT,                            -- when this job was included in an email digest
    UNIQUE (profile_id, url)
);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _edit_stamp() -> str:
    """updated_at for job ads. Precise to the microsecond, because it is also the version the automatic check
    is tied to: an edit in the same second as a finished check must still make that result stale."""
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    with _lock:
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()


# Columns added after the first release: (table, column, definition). Applied to older databases.
MIGRATIONS = [
    ("schedules", "notify_enabled", "INTEGER NOT NULL DEFAULT 0"),
    ("schedules", "notify_email", "TEXT NOT NULL DEFAULT ''"),
    ("runs", "notify_status", "TEXT"),
    ("jobs", "notified_at", "TEXT"),
    ("profiles", "user_id", "INTEGER REFERENCES users(id) ON DELETE CASCADE"),
    ("users", "role", "TEXT NOT NULL DEFAULT 'seeker'"),
    ("users", "is_admin", "INTEGER NOT NULL DEFAULT 0"),
    # Ads that were already live before moderation existed stay approved; new ads are inserted as 'pending'.
    ("ads", "review", "TEXT NOT NULL DEFAULT 'approved'"),
    ("ads", "review_note", "TEXT NOT NULL DEFAULT ''"),
    ("ads", "ai_check", "TEXT"),
    ("ads", "reviewed_by", "INTEGER REFERENCES users(id) ON DELETE SET NULL"),
    ("ads", "reviewed_at", "TEXT"),
]


def init_db() -> None:
    with connect() as c:
        c.executescript(SCHEMA)
        for table, column, definition in MIGRATIONS:
            cols = {r["name"] for r in c.execute(f"PRAGMA table_info({table})")}
            if column not in cols:
                c.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
        c.execute("CREATE INDEX IF NOT EXISTS profiles_user ON profiles(user_id)")
        c.execute("CREATE INDEX IF NOT EXISTS ads_open ON ads(status, review, created_at)")
        c.execute("CREATE INDEX IF NOT EXISTS ad_reports_ad ON ad_reports(ad_id, resolved_at)")
        c.execute("CREATE INDEX IF NOT EXISTS ads_recruiter ON ads(recruiter_id)")
        c.execute("CREATE INDEX IF NOT EXISTS applications_ad ON applications(ad_id)")
        c.execute("DELETE FROM sessions WHERE expires_at < ?", (now_iso(),))
        # A run left 'running' by a crash/restart will never finish.
        c.execute(
            "UPDATE runs SET status='error', error='Interrupted by server restart', finished_at=? "
            "WHERE status='running'",
            (now_iso(),),
        )


# ---------------------------------------------------------------- users & sessions

def create_user(email: str, password_hash: str, role: str = "seeker") -> int | None:
    """Create a user; returns None if the email is taken. The first job-seeker account takes over any
    profiles created before accounts existed."""
    with connect() as c:
        first = c.execute("SELECT COUNT(*) FROM users WHERE role='seeker'").fetchone()[0] == 0 and role == "seeker"
        try:
            cur = c.execute(
                "INSERT INTO users (email, password_hash, role, created_at) VALUES (?,?,?,?)",
                (email, password_hash, role, now_iso()),
            )
        except sqlite3.IntegrityError:
            return None
        uid = cur.lastrowid
        if first:
            c.execute("UPDATE profiles SET user_id=? WHERE user_id IS NULL", (uid,))
        return uid


def get_user(user_id: int) -> dict[str, Any] | None:
    with connect() as c:
        r = c.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    return dict(r) if r else None


def get_user_by_email(email: str) -> dict[str, Any] | None:
    with connect() as c:
        r = c.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
    return dict(r) if r else None


def set_password(user_id: int, password_hash: str) -> None:
    """Change the password and sign the user out everywhere."""
    with connect() as c:
        c.execute("UPDATE users SET password_hash=? WHERE id=?", (password_hash, user_id))
        c.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))
        c.execute("UPDATE password_resets SET used_at=? WHERE user_id=? AND used_at IS NULL", (now_iso(), user_id))


def delete_user(user_id: int) -> None:
    with connect() as c:
        c.execute("DELETE FROM users WHERE id=?", (user_id,))


def create_session(token_hash: str, user_id: int, expires_at: str) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)",
            (token_hash, user_id, now_iso(), expires_at),
        )


def session_user(token_hash: str) -> dict[str, Any] | None:
    with connect() as c:
        r = c.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?",
            (token_hash, now_iso()),
        ).fetchone()
    return dict(r) if r else None


def delete_session(token_hash: str) -> None:
    with connect() as c:
        c.execute("DELETE FROM sessions WHERE token_hash=?", (token_hash,))


def delete_user_sessions(user_id: int) -> None:
    with connect() as c:
        c.execute("DELETE FROM sessions WHERE user_id=?", (user_id,))


def is_email_verified(user_id: int, email: str) -> bool:
    with connect() as c:
        r = c.execute(
            "SELECT 1 FROM verified_emails WHERE user_id=? AND email=?", (user_id, (email or "").strip().lower())
        ).fetchone()
    return r is not None


def create_email_verification(token_hash: str, user_id: int, email: str, expires_at: str) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO email_verifications (token_hash, user_id, email, created_at, expires_at) VALUES (?,?,?,?,?)",
            (token_hash, user_id, email.strip().lower(), now_iso(), expires_at),
        )


def get_email_verification(token_hash: str) -> dict[str, Any] | None:
    """An unused, unexpired verification."""
    with connect() as c:
        r = c.execute(
            "SELECT v.*, u.email AS account_email FROM email_verifications v JOIN users u ON u.id=v.user_id "
            "WHERE v.token_hash=? AND v.used_at IS NULL AND v.expires_at>?",
            (token_hash, now_iso()),
        ).fetchone()
    return dict(r) if r else None


def confirm_email_verification(token_hash: str) -> dict[str, Any] | None:
    """Use up a verification token and mark its address verified. Returns the verification, or None."""
    with connect() as c:
        r = c.execute(
            "SELECT * FROM email_verifications WHERE token_hash=? AND used_at IS NULL AND expires_at>?",
            (token_hash, now_iso()),
        ).fetchone()
        if not r:
            return None
        now = now_iso()
        c.execute("UPDATE email_verifications SET used_at=? WHERE token_hash=?", (now, token_hash))
        # Any other outstanding links for the same address are no longer needed.
        c.execute(
            "UPDATE email_verifications SET used_at=? WHERE user_id=? AND email=? AND used_at IS NULL",
            (now, r["user_id"], r["email"]),
        )
        c.execute(
            "INSERT OR IGNORE INTO verified_emails (user_id, email, verified_at) VALUES (?,?,?)",
            (r["user_id"], r["email"], now),
        )
        return dict(r)


def create_password_reset(token_hash: str, user_id: int, expires_at: str) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?,?,?)",
            (token_hash, user_id, expires_at),
        )


def valid_password_reset(token_hash: str) -> int | None:
    """User id for an unused, unexpired reset token."""
    with connect() as c:
        r = c.execute(
            "SELECT user_id FROM password_resets WHERE token_hash=? AND used_at IS NULL AND expires_at>?",
            (token_hash, now_iso()),
        ).fetchone()
    return r[0] if r else None


# ---------------------------------------------------------------- profiles

def create_profile(user_id: int, name: str, cv_filename: str, cv_text: str, profile: dict[str, Any]) -> int:
    with connect() as c:
        cur = c.execute(
            "INSERT INTO profiles (user_id, name, cv_filename, cv_text, profile_json, created_at) VALUES (?,?,?,?,?,?)",
            (user_id, name, cv_filename, cv_text, json.dumps(profile), now_iso()),
        )
        pid = cur.lastrowid
        c.execute("INSERT INTO schedules (profile_id) VALUES (?)", (pid,))
        return pid


def list_profiles(user_id: int) -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute(
            "SELECT p.id, p.name, p.created_at, s.enabled, s.frequency, s.next_run_at, "
            "(SELECT COUNT(*) FROM jobs j WHERE j.profile_id=p.id AND j.status='new') AS n_new "
            "FROM profiles p JOIN schedules s ON s.profile_id=p.id WHERE p.user_id=? ORDER BY p.id DESC",
            (user_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def get_profile(pid: int) -> dict[str, Any] | None:
    with connect() as c:
        r = c.execute("SELECT * FROM profiles WHERE id=?", (pid,)).fetchone()
    if not r:
        return None
    d = dict(r)
    d["profile"] = json.loads(d.pop("profile_json"))
    return d


def update_profile_data(pid: int, profile: dict[str, Any]) -> None:
    with connect() as c:
        c.execute("UPDATE profiles SET profile_json=? WHERE id=?", (json.dumps(profile), pid))


def delete_profile(pid: int) -> None:
    with connect() as c:
        c.execute("DELETE FROM profiles WHERE id=?", (pid,))


# ---------------------------------------------------------------- schedules

SCHEDULE_FIELDS = ("enabled", "frequency", "run_time", "weekday", "location", "remote", "keywords", "sites", "min_score")


def get_schedule(pid: int) -> dict[str, Any] | None:
    with connect() as c:
        r = c.execute("SELECT * FROM schedules WHERE profile_id=?", (pid,)).fetchone()
    return dict(r) if r else None


def save_schedule(pid: int, values: dict[str, Any], next_run_at: str | None) -> None:
    sets = ", ".join(f"{k}=?" for k in SCHEDULE_FIELDS)
    with connect() as c:
        c.execute(
            f"UPDATE schedules SET {sets}, next_run_at=? WHERE profile_id=?",
            (*[values[k] for k in SCHEDULE_FIELDS], next_run_at, pid),
        )


def due_schedules(now: str) -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute(
            "SELECT * FROM schedules WHERE enabled=1 AND next_run_at IS NOT NULL AND next_run_at<=?", (now,)
        ).fetchall()
    return [dict(r) for r in rows]


def mark_schedule_ran(pid: int, ran_at: str, next_run_at: str | None) -> None:
    with connect() as c:
        c.execute("UPDATE schedules SET last_run_at=?, next_run_at=? WHERE profile_id=?", (ran_at, next_run_at, pid))


# ---------------------------------------------------------------- runs

def start_run(pid: int, trigger: str) -> int | None:
    """Create a run, or return None if one is already in progress for this profile."""
    with connect() as c:
        busy = c.execute("SELECT 1 FROM runs WHERE profile_id=? AND status='running'", (pid,)).fetchone()
        if busy:
            return None
        cur = c.execute(
            "INSERT INTO runs (profile_id, trigger, status, started_at) VALUES (?,?, 'running', ?)",
            (pid, trigger, now_iso()),
        )
        return cur.lastrowid


def finish_run(run_id: int, n_new: int = 0, error: str | None = None) -> None:
    with connect() as c:
        c.execute(
            "UPDATE runs SET status=?, finished_at=?, n_new=?, error=? WHERE id=?",
            ("error" if error else "done", now_iso(), n_new, error, run_id),
        )


def set_run_notify_status(run_id: int, text: str) -> None:
    with connect() as c:
        c.execute("UPDATE runs SET notify_status=? WHERE id=?", (text[:500], run_id))


def list_runs(pid: int, limit: int = 10) -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute("SELECT * FROM runs WHERE profile_id=? ORDER BY id DESC LIMIT ?", (pid, limit)).fetchall()
    return [dict(r) for r in rows]


def save_notifications(pid: int, enabled: bool, email: str) -> None:
    with connect() as c:
        was = c.execute("SELECT notify_enabled FROM schedules WHERE profile_id=?", (pid,)).fetchone()
        c.execute("UPDATE schedules SET notify_enabled=?, notify_email=? WHERE profile_id=?", (int(enabled), email, pid))
        if enabled and was and not was[0]:
            # Turning emails on: only jobs found from now on should be emailed, not the whole backlog.
            c.execute("UPDATE jobs SET notified_at=? WHERE profile_id=? AND notified_at IS NULL", (now_iso(), pid))


# ---------------------------------------------------------------- jobs

def known_urls(pid: int) -> set[str]:
    """Every posting this profile has already seen: shown to the user or skipped as a poor fit."""
    with connect() as c:
        return {r[0] for r in c.execute(
            "SELECT url FROM jobs WHERE profile_id=? UNION SELECT url FROM skipped_jobs WHERE profile_id=?",
            (pid, pid),
        )}


def recent_urls(pid: int, limit: int = 100, web_only: bool = False) -> list[str]:
    """The most recently seen postings (shown or skipped), newest first. With web_only, leaves out
    jobs posted on this site (stored as "/jobs/<id>")."""
    web = " AND url LIKE 'http%'" if web_only else ""
    with connect() as c:
        rows = c.execute(
            f"SELECT url, t FROM (SELECT url, found_at AS t, id AS k FROM jobs WHERE profile_id=?{web} "
            f"UNION ALL SELECT url, seen_at AS t, 0 AS k FROM skipped_jobs WHERE profile_id=?{web}) "
            "ORDER BY t DESC, k DESC LIMIT ?",
            (pid, pid, limit),
        ).fetchall()
    return [r[0] for r in rows]


def add_skipped(pid: int, jobs: list[dict[str, Any]]) -> None:
    with connect() as c:
        c.executemany(
            "INSERT OR IGNORE INTO skipped_jobs (profile_id, url, match_score, seen_at) VALUES (?,?,?,?)",
            [(pid, j["url"], int(j["match_score"]), now_iso()) for j in jobs],
        )


def clear_skipped(pid: int) -> None:
    with connect() as c:
        c.execute("DELETE FROM skipped_jobs WHERE profile_id=?", (pid,))


def add_jobs(pid: int, run_id: int, jobs: list[dict[str, Any]]) -> int:
    added = 0
    with connect() as c:
        for j in jobs:
            cur = c.execute(
                "INSERT OR IGNORE INTO jobs (profile_id, run_id, url, title, company, location, source, summary, "
                "match_score, match_reason, matched_skills, missing_skills, found_at) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                (
                    pid, run_id, j["url"], j["title"], j.get("company", ""), j.get("location", ""),
                    j.get("source", ""), j.get("summary", ""), int(j.get("match_score", 0)),
                    j.get("match_reason", ""), json.dumps(j.get("matched_skills", [])),
                    json.dumps(j.get("missing_skills", [])), now_iso(),
                ),
            )
            added += cur.rowcount
    return added


def list_jobs(pid: int, status: str | None = None) -> list[dict[str, Any]]:
    q = "SELECT * FROM jobs WHERE profile_id=?"
    args: list[Any] = [pid]
    if status:
        q += " AND status=?"
        args.append(status)
    else:
        q += " AND status!='dismissed'"
    q += " ORDER BY found_at DESC, match_score DESC"
    with connect() as c:
        rows = c.execute(q, args).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["matched_skills"] = json.loads(d["matched_skills"])
        d["missing_skills"] = json.loads(d["missing_skills"])
        out.append(d)
    return out


def set_job_status(pid: int, job_id: int, status: str) -> None:
    with connect() as c:
        c.execute("UPDATE jobs SET status=? WHERE id=? AND profile_id=?", (status, job_id, pid))


def unnotified_jobs(pid: int) -> list[dict[str, Any]]:
    """New jobs not yet emailed, best match first."""
    with connect() as c:
        rows = c.execute(
            "SELECT * FROM jobs WHERE profile_id=? AND status='new' AND notified_at IS NULL "
            "ORDER BY match_score DESC, id",
            (pid,),
        ).fetchall()
    out = []
    for r in rows:
        d = dict(r)
        d["matched_skills"] = json.loads(d["matched_skills"])
        d["missing_skills"] = json.loads(d["missing_skills"])
        out.append(d)
    return out


def mark_notified(job_ids: list[int]) -> None:
    if not job_ids:
        return
    with connect() as c:
        c.executemany("UPDATE jobs SET notified_at=? WHERE id=?", [(now_iso(), i) for i in job_ids])


def mark_run_notified(run_id: int) -> None:
    """Jobs from a search the user started themselves don't need emailing; they're already looking."""
    with connect() as c:
        c.execute("UPDATE jobs SET notified_at=? WHERE run_id=? AND notified_at IS NULL", (now_iso(), run_id))


# ---------------------------------------------------------------- companies (recruiters)

def get_company(user_id: int) -> dict[str, Any] | None:
    with connect() as c:
        r = c.execute("SELECT * FROM companies WHERE user_id=?", (user_id,)).fetchone()
    return dict(r) if r else None


def save_company(user_id: int, name: str, website: str, location: str, about: str) -> None:
    with connect() as c:
        c.execute(
            "INSERT INTO companies (user_id, name, website, location, about, updated_at) VALUES (?,?,?,?,?,?) "
            "ON CONFLICT(user_id) DO UPDATE SET name=excluded.name, website=excluded.website, "
            "location=excluded.location, about=excluded.about, updated_at=excluded.updated_at",
            (user_id, name, website, location, about, now_iso()),
        )


# ---------------------------------------------------------------- ads

AD_FIELDS = ("title", "location", "work_mode", "employment", "salary", "description", "skills")

_AD_SELECT = (
    "SELECT a.*, co.name AS company, co.website AS company_website, co.about AS company_about, "
    "(SELECT COUNT(*) FROM applications x WHERE x.ad_id=a.id) AS n_applications, "
    "(SELECT COUNT(*) FROM applications x WHERE x.ad_id=a.id AND x.status='new') AS n_new_applications, "
    "(SELECT COUNT(*) FROM ad_reports r WHERE r.ad_id=a.id AND r.resolved_at IS NULL) AS n_open_reports "
    "FROM ads a LEFT JOIN companies co ON co.user_id=a.recruiter_id "
)


LIVE = "a.status='open' AND a.review='approved'"


def _ad(r: sqlite3.Row) -> dict[str, Any]:
    d = dict(r)
    d["skills"] = json.loads(d["skills"])
    d["ai_check"] = json.loads(d["ai_check"]) if d.get("ai_check") else None
    d["live"] = d["status"] == "open" and d["review"] == "approved"
    return d


def create_ad(recruiter_id: int, values: dict[str, Any]) -> int:
    now = now_iso()
    with connect() as c:
        cur = c.execute(
            "INSERT INTO ads (recruiter_id, title, location, work_mode, employment, salary, description, skills, "
            "review, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,'pending',?,?)",
            (recruiter_id, *[json.dumps(values[k]) if k == "skills" else values[k] for k in AD_FIELDS], now, now),
        )
        return cur.lastrowid


def update_ad(ad_id: int, values: dict[str, Any]) -> None:
    """Save edits. Edited content is reviewed again, so the ad goes back to 'pending'."""
    sets = ", ".join(f"{k}=?" for k in AD_FIELDS)
    with connect() as c:
        c.execute(
            f"UPDATE ads SET {sets}, review='pending', review_note='', ai_check=NULL, reviewed_by=NULL, "
            "reviewed_at=NULL, updated_at=? WHERE id=?",
            (*[json.dumps(values[k]) if k == "skills" else values[k] for k in AD_FIELDS], _edit_stamp(), ad_id),
        )


def set_ad_status(ad_id: int, status: str) -> None:
    with connect() as c:
        # Not updated_at: that marks content edits, and an automatic check running now must still count.
        c.execute("UPDATE ads SET status=? WHERE id=?", (status, ad_id))


def delete_ad(ad_id: int) -> None:
    with connect() as c:
        c.execute("DELETE FROM ads WHERE id=?", (ad_id,))


def get_ad(ad_id: int) -> dict[str, Any] | None:
    with connect() as c:
        r = c.execute(_AD_SELECT + "WHERE a.id=?", (ad_id,)).fetchone()
    return _ad(r) if r else None


def recruiter_ads(recruiter_id: int) -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute(_AD_SELECT + "WHERE a.recruiter_id=? ORDER BY a.status='closed', a.id DESC",
                         (recruiter_id,)).fetchall()
    return [_ad(r) for r in rows]


def open_ads(q: str = "", location: str = "", work_mode: str = "", limit: int = 100) -> list[dict[str, Any]]:
    sql = _AD_SELECT + "WHERE " + LIVE
    args: list[Any] = []
    for word in q.split()[:8]:
        like = f"%{word.replace('%', '').replace('_', '')}%"
        sql += " AND (a.title LIKE ? OR a.description LIKE ? OR a.skills LIKE ? OR co.name LIKE ?)"
        args += [like] * 4
    if location.strip():
        sql += " AND a.location LIKE ?"
        args.append(f"%{location.strip()}%")
    if work_mode:
        sql += " AND a.work_mode=?"
        args.append(work_mode)
    sql += " ORDER BY a.id DESC LIMIT ?"
    args.append(limit)
    with connect() as c:
        rows = c.execute(sql, args).fetchall()
    return [_ad(r) for r in rows]


# ---------------------------------------------------------------- applications

def create_application(ad_id: int, seeker_id: int, profile: dict[str, Any], email: str, note: str) -> int | None:
    """Returns None if this seeker already applied to this ad."""
    prof = profile["profile"]
    with connect() as c:
        try:
            cur = c.execute(
                "INSERT INTO applications (ad_id, seeker_id, profile_id, name, email, headline, skills, cv_text, "
                "note, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
                (ad_id, seeker_id, profile["id"], prof.get("full_name") or profile["name"], email,
                 prof.get("headline", ""), json.dumps(prof.get("hard_skills", [])[:30]), profile["cv_text"],
                 note, now_iso()),
            )
        except sqlite3.IntegrityError:
            return None
        return cur.lastrowid


def _application(r: sqlite3.Row) -> dict[str, Any]:
    d = dict(r)
    d["skills"] = json.loads(d["skills"])
    return d


def ad_applications(ad_id: int) -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute(
            "SELECT * FROM applications WHERE ad_id=? ORDER BY status='rejected', id DESC", (ad_id,)
        ).fetchall()
    return [_application(r) for r in rows]


def get_application(app_id: int) -> dict[str, Any] | None:
    with connect() as c:
        r = c.execute(
            "SELECT x.*, a.recruiter_id, a.title AS ad_title FROM applications x JOIN ads a ON a.id=x.ad_id "
            "WHERE x.id=?", (app_id,)
        ).fetchone()
    return _application(r) if r else None


def set_application_status(app_id: int, status: str) -> None:
    with connect() as c:
        c.execute("UPDATE applications SET status=? WHERE id=?", (status, app_id))


def seeker_applications(seeker_id: int) -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute(
            "SELECT x.id, x.ad_id, x.status, x.created_at, x.note, a.title, a.location, "
            f"CASE WHEN {LIVE} THEN 'open' ELSE 'closed' END AS ad_status, "
            "co.name AS company FROM applications x JOIN ads a ON a.id=x.ad_id "
            "LEFT JOIN companies co ON co.user_id=a.recruiter_id WHERE x.seeker_id=? ORDER BY x.id DESC",
            (seeker_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def applied_ad_ids(seeker_id: int) -> set[int]:
    with connect() as c:
        return {r[0] for r in c.execute("SELECT ad_id FROM applications WHERE seeker_id=?", (seeker_id,))}


def ads_posted_since(recruiter_id: int, since: str) -> int:
    with connect() as c:
        return c.execute("SELECT COUNT(*) FROM ads WHERE recruiter_id=? AND created_at>=?",
                         (recruiter_id, since)).fetchone()[0]


# ---------------------------------------------------------------- moderation

def set_admin(user_id: int, is_admin: bool) -> None:
    with connect() as c:
        c.execute("UPDATE users SET is_admin=? WHERE id=?", (int(is_admin), user_id))


def save_ai_check(ad_id: int, check: dict[str, Any], updated_at: str) -> bool:
    """Store the automatic check, unless the ad was edited again meanwhile. Returns whether it was stored."""
    with connect() as c:
        cur = c.execute("UPDATE ads SET ai_check=? WHERE id=? AND updated_at=? AND review='pending'",
                        (json.dumps(check), ad_id, updated_at))
        return cur.rowcount == 1


def decide_ad(ad_id: int, review: str, note: str = "", reviewer_id: int | None = None,
              only_if_updated_at: str | None = None) -> bool:
    """Approve or reject an ad and close its open reports. Returns whether it changed."""
    q = "UPDATE ads SET review=?, review_note=?, reviewed_by=?, reviewed_at=? WHERE id=?"
    args: list[Any] = [review, note, reviewer_id, now_iso(), ad_id]
    if only_if_updated_at:
        q += " AND updated_at=? AND review='pending'"
        args.append(only_if_updated_at)
    with connect() as c:
        changed = c.execute(q, args).rowcount == 1
        if changed:
            c.execute("UPDATE ad_reports SET resolved_at=? WHERE ad_id=? AND resolved_at IS NULL", (now_iso(), ad_id))
        return changed


def moderation_queue() -> list[dict[str, Any]]:
    """Ads waiting for a person: pending review (and not withdrawn), or live with open reports."""
    with connect() as c:
        rows = c.execute(
            _AD_SELECT + "WHERE (a.review='pending' AND a.status='open') OR "
            "(a.review='approved' AND EXISTS (SELECT 1 FROM ad_reports r WHERE r.ad_id=a.id AND r.resolved_at IS NULL)) "
            "ORDER BY a.updated_at"
        ).fetchall()
    return [_ad(r) for r in rows]


def unchecked_ads(edited_before: str) -> list[int]:
    """Open ads still waiting for their automatic check, last edited before the given time."""
    with connect() as c:
        rows = c.execute("SELECT id FROM ads WHERE review='pending' AND status='open' AND ai_check IS NULL "
                         "AND updated_at < ? ORDER BY updated_at LIMIT 20", (edited_before,)).fetchall()
    return [r["id"] for r in rows]


def recently_reviewed(limit: int = 30) -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute(
            _AD_SELECT.replace("FROM ads a", ", u.email AS reviewer_email FROM ads a LEFT JOIN users u ON u.id=a.reviewed_by")
            + "WHERE a.reviewed_at IS NOT NULL ORDER BY a.reviewed_at DESC LIMIT ?", (limit,)
        ).fetchall()
    return [_ad(r) for r in rows]


def add_report(ad_id: int, reporter_id: int, reason: str, details: str) -> bool:
    """Returns False if this user already has an open report on this ad."""
    with connect() as c:
        try:
            c.execute("INSERT INTO ad_reports (ad_id, reporter_id, reason, details, created_at) VALUES (?,?,?,?,?)",
                      (ad_id, reporter_id, reason, details, now_iso()))
        except sqlite3.IntegrityError:
            return False
        return True


def open_reports(ad_id: int) -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute(
            "SELECT r.*, u.email AS reporter_email FROM ad_reports r JOIN users u ON u.id=r.reporter_id "
            "WHERE r.ad_id=? AND r.resolved_at IS NULL ORDER BY r.id", (ad_id,)
        ).fetchall()
    return [dict(r) for r in rows]


def hide_for_review(ad_id: int, note: str) -> None:
    """Take a live ad off the job board until a moderator looks at it (reports stay open)."""
    with connect() as c:
        c.execute("UPDATE ads SET review='pending', review_note=? WHERE id=? AND review='approved'", (note, ad_id))


def dismiss_reports(ad_id: int) -> None:
    with connect() as c:
        c.execute("UPDATE ad_reports SET resolved_at=? WHERE ad_id=? AND resolved_at IS NULL", (now_iso(), ad_id))
