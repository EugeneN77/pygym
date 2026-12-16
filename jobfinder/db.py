"""SQLite storage for profiles, search schedules, search runs and found jobs."""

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
]


def init_db() -> None:
    with connect() as c:
        c.executescript(SCHEMA)
        for table, column, definition in MIGRATIONS:
            cols = {r["name"] for r in c.execute(f"PRAGMA table_info({table})")}
            if column not in cols:
                c.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")
        # A run left 'running' by a crash/restart will never finish.
        c.execute(
            "UPDATE runs SET status='error', error='Interrupted by server restart', finished_at=? "
            "WHERE status='running'",
            (now_iso(),),
        )


# ---------------------------------------------------------------- profiles

def create_profile(name: str, cv_filename: str, cv_text: str, profile: dict[str, Any]) -> int:
    with connect() as c:
        cur = c.execute(
            "INSERT INTO profiles (name, cv_filename, cv_text, profile_json, created_at) VALUES (?,?,?,?,?)",
            (name, cv_filename, cv_text, json.dumps(profile), now_iso()),
        )
        pid = cur.lastrowid
        c.execute("INSERT INTO schedules (profile_id) VALUES (?)", (pid,))
        return pid


def list_profiles() -> list[dict[str, Any]]:
    with connect() as c:
        rows = c.execute(
            "SELECT p.id, p.name, p.created_at, s.enabled, s.frequency, s.next_run_at, "
            "(SELECT COUNT(*) FROM jobs j WHERE j.profile_id=p.id AND j.status='new') AS n_new "
            "FROM profiles p JOIN schedules s ON s.profile_id=p.id ORDER BY p.id DESC"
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
    with connect() as c:
        return {r[0] for r in c.execute("SELECT url FROM jobs WHERE profile_id=?", (pid,))}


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
