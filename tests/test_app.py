"""End-to-end tests with a fake Claude client (no network or API key needed)."""

import json
import os
import tempfile
from datetime import datetime, timezone
from types import SimpleNamespace as NS

os.environ["JOBFINDER_DB"] = os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["JOBFINDER_DISABLE_SCHEDULER"] = "1"

import pytest
from fastapi.testclient import TestClient

from jobfinder import ai, db, scheduler
from jobfinder.app import app

PROFILE = {
    "full_name": "Ada Lovelace", "headline": "Senior Python engineer", "summary": "Backend engineer.",
    "seniority": "senior", "years_experience": 8, "target_titles": ["Senior Backend Engineer"],
    "hard_skills": ["Python", "PostgreSQL", "AWS"], "soft_skills": ["Mentoring"], "industries": ["Fintech"],
    "languages": ["English"], "certifications": [], "locations": ["London, UK"],
}

CV = "Ada Lovelace\nSenior Python engineer with 8 years building backend systems in Python, PostgreSQL and AWS.\n"


def text_block(t):
    return NS(type="text", text=t)


class FakeMessages:
    def __init__(self):
        self.calls = []

    def create(self, **kw):
        self.calls.append(kw)
        if "tools" not in kw and kw["output_config"].get("format", {}).get("schema") is ai.PROFILE_SCHEMA:
            return NS(stop_reason="end_turn", content=[text_block(json.dumps(PROFILE))])
        schema = kw["output_config"].get("format", {}).get("schema")
        if schema is ai.MODERATION_SCHEMA:  # flags ads that lure applicants off the site, approves the rest
            ad = json.loads(kw["messages"][0]["content"].split("<job_ad>\n", 1)[1].split("\n</job_ad>")[0])["ad"]
            if "whatsapp" in ad["description"].lower():
                return NS(stop_reason="end_turn", content=[text_block(json.dumps({
                    "decision": "flag", "severity": "high", "summary": "Asks applicants to move to WhatsApp.",
                    "concerns": [{"category": "off_platform_lure", "explanation": "Apply via WhatsApp only."}]}))])
            return NS(stop_reason="end_turn", content=[text_block(json.dumps({
                "decision": "approve", "severity": "none", "summary": "Ordinary job ad.", "concerns": []}))])
        if schema is ai.ADS_SCHEMA:  # scoring ads posted on the site
            ads = json.loads(kw["messages"][0]["content"].split("<ads>\n", 1)[1].split("\n</ads>")[0])
            return NS(stop_reason="end_turn", content=[text_block(json.dumps({"matches": [
                {"ad_id": a["ad_id"], "match_score": 90 if "Python" in a["skills"] else 20,
                 "match_reason": "Site ad fit.", "matched_skills": ["Python"], "missing_skills": []}
                for a in ads] + [{"ad_id": 99999, "match_score": 100, "match_reason": "bogus",
                                  "matched_skills": [], "missing_skills": []}]}))])
        if "tools" in kw:  # research step
            return NS(stop_reason="end_turn", container=None, content=[
                NS(type="server_tool_use"),
                NS(type="web_search_tool_result", content=[
                    NS(url="https://boards.greenhouse.io/acme/jobs/1", title="Senior Backend Engineer"),
                    NS(url="https://jobs.lever.co/beta/2/", title="Python Dev"),
                ]),
                text_block("Found: Senior Backend Engineer at Acme https://boards.greenhouse.io/acme/jobs/1 ..."),
            ])
        jobs = [
            dict(url="https://boards.greenhouse.io/acme/jobs/1", title="Senior Backend Engineer", company="Acme",
                 location="London", source="Greenhouse", summary="Build APIs.", match_score=88,
                 match_reason="Strong Python fit.", matched_skills=["Python"], missing_skills=["Go"]),
            dict(url="https://jobs.lever.co/beta/2", title="Python Dev", company="Beta", location="Remote",
                 source="Lever", summary="Python.", match_score=30, match_reason="Too junior.",
                 matched_skills=[], missing_skills=[]),
            dict(url="https://made-up.example.com/job", title="Hallucinated", company="X", location="", source="",
                 summary="", match_score=99, match_reason="", matched_skills=[], missing_skills=[]),
        ]
        return NS(stop_reason="end_turn", content=[text_block(json.dumps({"jobs": jobs}))])


@pytest.fixture()
def fake():
    m = FakeMessages()
    ai.set_client(NS(beta=NS(messages=m)))
    return m


_n = 0


def signup(c, email=None, password="correct horse battery", role="seeker"):
    global _n
    _n += 1
    email = email or f"user{_n}@example.com"
    r = c.post("/signup", data={"email": email, "password": password, "role": role}, follow_redirects=False)
    assert r.status_code == 303, r.text
    return email


@pytest.fixture()
def client():
    """A test client already signed in as a fresh user."""
    from jobfinder import auth
    auth.login_limiter.reset_all(); auth.signup_limiter.reset_all(); auth.reset_limiter.reset_all()
    with TestClient(app) as c:
        mark_verified(signup(c))
        yield c


def mark_verified(email):
    """Skip the confirmation email for tests that aren't about it."""
    user = db.get_user_by_email(email)
    with db.connect() as conn:
        conn.execute("INSERT OR IGNORE INTO verified_emails (user_id, email, verified_at) VALUES (?,?,?)",
                     (user["id"], email, db.now_iso()))


def upload(client):
    r = client.post("/profiles", files={"cv": ("cv.txt", CV.encode(), "text/plain")}, follow_redirects=False)
    assert r.status_code == 303, r.text
    return int(r.headers["location"].split("/")[2].split("?")[0])


def test_upload_extracts_skills(client, fake):
    pid = upload(client)
    page = client.get(f"/profiles/{pid}").text
    assert "PostgreSQL" in page and "Senior Python engineer" in page
    assert db.get_schedule(pid)["location"] == "London, UK"
    assert fake.calls[0]["model"] == ai.MODEL


def test_bad_upload(client, fake):
    r = client.post("/profiles", files={"cv": ("cv.exe", b"MZ" * 100, "application/octet-stream")})
    assert r.status_code == 400 and "Unsupported file type" in r.text


def test_search_filters_and_dedupes(client, fake):
    pid = upload(client)
    client.post(f"/profiles/{pid}/schedule", data={"min_score": 50, "frequency": "daily", "run_time": "08:00",
                                                   "remote": "any", "sites": "https://www.linkedin.com/, bad host"})
    assert db.get_schedule(pid)["sites"] == "linkedin.com"
    run_id = scheduler.run_search(pid, "manual")
    jobs = db.list_jobs(pid)
    # low score filtered by min_score, hallucinated URL dropped
    assert [j["title"] for j in jobs] == ["Senior Backend Engineer"]
    assert db.list_runs(pid)[0]["id"] == run_id and db.list_runs(pid)[0]["n_new"] == 1
    research_call = next(c for c in fake.calls if "tools" in c)
    assert research_call["tools"][0]["allowed_domains"] == ["linkedin.com"]
    # second run: already-known URL is not added again
    scheduler.run_search(pid, "manual")
    assert len(db.list_jobs(pid)) == 1
    assert "https://boards.greenhouse.io/acme/jobs/1" in next(c for c in fake.calls[::-1] if "tools" in c)["messages"][0]["content"]


def test_job_status_and_edit_skills(client, fake):
    pid = upload(client)
    scheduler.run_search(pid, "manual")
    job = db.list_jobs(pid)[0]
    client.post(f"/profiles/{pid}/jobs/{job['id']}/status", data={"status": "dismissed"})
    assert db.list_jobs(pid) == []
    assert len(db.list_jobs(pid, "dismissed")) == 1
    client.post(f"/profiles/{pid}/skills", data={"hard_skills": "Rust, Go\nRust", "years_experience": "9"})
    prof = db.get_profile(pid)["profile"]
    assert prof["hard_skills"] == ["Rust", "Go"] and prof["years_experience"] == 9


def test_error_is_recorded(client, fake):
    pid = upload(client)

    def boom(**kw):
        raise ai.AIError("nope")
    fake.create = boom
    scheduler.run_search(pid, "manual")
    r = db.list_runs(pid)[0]
    assert r["status"] == "error" and r["error"] == "nope"


def test_next_run():
    t = datetime(2026, 12, 16, 9, 0, tzinfo=timezone.utc)  # Wednesday
    assert scheduler.next_run("daily", "08:00", 0, t) == datetime(2026, 12, 17, 8, 0, tzinfo=timezone.utc)
    assert scheduler.next_run("daily", "10:30", 0, t) == datetime(2026, 12, 16, 10, 30, tzinfo=timezone.utc)
    assert scheduler.next_run("weekly", "08:00", 0, t) == datetime(2026, 12, 21, 8, 0, tzinfo=timezone.utc)
    assert scheduler.next_run("weekly", "10:00", 2, t) == datetime(2026, 12, 16, 10, 0, tzinfo=timezone.utc)
    assert scheduler.next_run("every_12h", "08:00", 0, t) == datetime(2026, 12, 16, 20, 0, tzinfo=timezone.utc)
    assert scheduler.next_run("every_12h", "22:00", 0, t) == datetime(2026, 12, 16, 10, 0, tzinfo=timezone.utc)


def test_tick_runs_due_schedules(client, fake, monkeypatch):
    pid = upload(client)
    client.post(f"/profiles/{pid}/schedule", data={"enabled": "1", "frequency": "daily", "run_time": "08:00",
                                                   "remote": "any", "min_score": 0})
    started = []
    monkeypatch.setattr(scheduler, "run_search_async", lambda p, t: started.append((p, t)))
    future = datetime(2030, 1, 1, 12, 0, tzinfo=timezone.utc)
    assert pid in scheduler.tick(future)
    assert (pid, "schedule") in started
    assert db.get_schedule(pid)["next_run_at"].startswith("2030-01-02T08:00")
