"""Background scheduler: runs each profile's job search at its configured time."""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timedelta, timezone

from . import ai, auth, db, notifier

log = logging.getLogger("jobfinder.scheduler")

FREQUENCIES = {"daily", "weekly", "every_12h"}
TICK_SECONDS = 30


def next_run(frequency: str, run_time: str, weekday: int, after: datetime | None = None) -> datetime:
    """Next UTC time strictly after `after` that matches the schedule."""
    after = after or datetime.now(timezone.utc)
    hh, mm = (int(x) for x in run_time.split(":"))
    candidate = after.replace(hour=hh, minute=mm, second=0, microsecond=0)
    if frequency == "every_12h":
        while candidate <= after:
            candidate += timedelta(hours=12)
        # Also consider the slot 12h before the configured time, if it is sooner.
        earlier = candidate - timedelta(hours=12)
        return earlier if earlier > after else candidate
    if frequency == "weekly":
        candidate += timedelta(days=(weekday - candidate.weekday()) % 7)
        if candidate <= after:
            candidate += timedelta(days=7)
        return candidate
    # daily
    if candidate <= after:
        candidate += timedelta(days=1)
    return candidate


def run_search(profile_id: int, trigger: str) -> int | None:
    """Run one search for a profile. Returns the run id, or None if one was already running."""
    run_id = db.start_run(profile_id, trigger)
    if run_id is None:
        return None
    try:
        p = db.get_profile(profile_id)
        sched = db.get_schedule(profile_id)
        if not p or not sched:
            db.finish_run(run_id, error="Profile no longer exists")
            return run_id
        owner = db.get_user(p["user_id"]) if p.get("user_id") else None
        if owner and not auth.can_use_app(owner):
            db.finish_run(run_id, error="Confirm your email address to run searches")
            return run_id
        jobs = ai.search_jobs(p["profile"], sched, db.known_urls(profile_id))
        jobs = [j for j in jobs if j["match_score"] >= int(sched["min_score"])]
        n = db.add_jobs(profile_id, run_id, jobs)
        db.finish_run(run_id, n_new=n)
        log.info("profile %s: %s new jobs", profile_id, n)
    except Exception as e:  # keep the scheduler alive no matter what
        log.exception("search failed for profile %s", profile_id)
        db.finish_run(run_id, error=str(e) or e.__class__.__name__)
        return run_id
    try:
        if trigger == "schedule":
            notifier.notify_new_matches(profile_id, run_id)
        else:
            db.mark_run_notified(run_id)
    except Exception:
        log.exception("notification failed for profile %s", profile_id)
    return run_id


def run_search_async(profile_id: int, trigger: str = "manual") -> None:
    threading.Thread(target=run_search, args=(profile_id, trigger), daemon=True).start()


def tick(now: datetime | None = None) -> list[int]:
    """Start every due search. Returns the profile ids that were started."""
    now = now or datetime.now(timezone.utc)
    started = []
    for s in db.due_schedules(now.isoformat()):
        nxt = next_run(s["frequency"], s["run_time"], s["weekday"], after=now)
        db.mark_schedule_ran(s["profile_id"], now.replace(microsecond=0).isoformat(), nxt.isoformat())
        run_search_async(s["profile_id"], "schedule")
        started.append(s["profile_id"])
    return started


class Scheduler:
    def __init__(self) -> None:
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="jobfinder-scheduler", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        while not self._stop.is_set():
            try:
                tick()
            except Exception:
                log.exception("scheduler tick failed")
            self._stop.wait(TICK_SECONDS)
