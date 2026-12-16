"""What a search remembers between runs: the recent-links list given to Claude, and skipped poor fits."""

from jobfinder import ai, db, scheduler
from tests.test_app import client, fake, upload  # noqa: F401
from tests.test_recruiters import new_user, post_ad, setup_company  # noqa: F401

LOW = "https://jobs.lever.co/beta/2/"  # the fake web search scores this posting 30 (default minimum is 50)
GOOD = "https://boards.greenhouse.io/acme/jobs/1"


def research_prompts(fake):
    return [c["messages"][0]["content"] for c in fake.calls if "tools" in c]


def ad_scoring_calls(fake):
    return [c for c in fake.calls if c["output_config"].get("format", {}).get("schema") is ai.ADS_SCHEMA]


def test_low_scorers_are_remembered_not_shown(client, fake):
    pid = upload(client)
    scheduler.run_search(pid, "manual")
    assert [j["url"] for j in db.list_jobs(pid)] == [GOOD]
    assert LOW in db.known_urls(pid)  # remembered as skipped
    # Next run: Claude is told it has seen both, and nothing is added twice.
    scheduler.run_search(pid, "manual")
    assert LOW in research_prompts(fake)[-1] and GOOD in research_prompts(fake)[-1]
    assert [j["url"] for j in db.list_jobs(pid)] == [GOOD]
    with db.connect() as c:
        assert c.execute("SELECT COUNT(*) FROM skipped_jobs WHERE profile_id=?", (pid,)).fetchone()[0] == 1


def test_seen_list_is_the_most_recent_links(client, fake):
    pid = upload(client)
    with db.connect() as c:
        # 120 old links that sort LAST alphabetically, then 100 newer ones that sort first.
        for i in range(120):
            c.execute("INSERT INTO jobs (profile_id, url, title, found_at) VALUES (?,?,?,?)",
                      (pid, f"https://zzz.example/old-{i}", "Old", "2026-01-01T00:00:00+00:00"))
        for i in range(100):
            c.execute("INSERT INTO jobs (profile_id, url, title, found_at) VALUES (?,?,?,?)",
                      (pid, f"https://aaa.example/new-{i}", "New", "2026-12-01T00:00:00+00:00"))
        c.execute("INSERT INTO jobs (profile_id, url, title, found_at) VALUES (?,?,?,?)",
                  (pid, "/jobs/7", "Site ad", "2026-12-15T00:00:00+00:00"))
    scheduler.run_search(pid, "manual")
    prompt = research_prompts(fake)[-1]
    assert "https://aaa.example/new-0" in prompt and "https://aaa.example/new-99" in prompt
    assert "zzz.example" not in prompt  # the old, alphabetically-last ones are left out
    assert "/jobs/7" not in prompt  # site links aren't web results
    # The full set is still used to filter results, old links included.
    assert "https://zzz.example/old-0" in db.known_urls(pid)


def test_site_ads_below_minimum_are_not_rescored(client, fake):
    recruiter = new_user("recruiter")
    setup_company(recruiter)
    good = post_ad(recruiter)
    poor = post_ad(recruiter, title="Kotlin Developer", skills="Kotlin, Android")  # fake scores it 20
    pid = upload(client)
    scheduler.run_search(pid, "manual")
    assert f"/jobs/{good}" in [j["url"] for j in db.list_jobs(pid)]
    assert f"/jobs/{poor}" in db.known_urls(pid)
    before = len(ad_scoring_calls(fake))
    scheduler.run_search(pid, "manual")
    assert len(ad_scoring_calls(fake)) == before  # nothing new to score, so no Claude call at all
    # A newly posted ad is the only one scored next time.
    newer = post_ad(recruiter, title="Python Platform Engineer")
    scheduler.run_search(pid, "manual")
    scored = ad_scoring_calls(fake)[-1]["messages"][0]["content"]
    assert f'"ad_id": {newer}' in scored and f'"ad_id": {poor}' not in scored
    recruiter.__exit__(None, None, None)


def test_editing_profile_gives_skipped_jobs_another_chance(client, fake):
    pid = upload(client)
    scheduler.run_search(pid, "manual")
    assert LOW in db.known_urls(pid)
    client.post(f"/profiles/{pid}/skills", data={"hard_skills": "Python, PostgreSQL, AWS"})  # no real change
    assert LOW in db.known_urls(pid)
    client.post(f"/profiles/{pid}/skills", data={"hard_skills": "Python, PostgreSQL, AWS, Kotlin"})
    assert LOW not in db.known_urls(pid)
    assert GOOD in db.known_urls(pid)  # shown jobs are never forgotten


def test_lowering_minimum_score_gives_skipped_jobs_another_chance(client, fake):
    pid = upload(client)
    form = {"frequency": "daily", "run_time": "08:00", "remote": "any"}
    scheduler.run_search(pid, "manual")
    client.post(f"/profiles/{pid}/schedule", data={**form, "min_score": 60})  # raising: keep skipped
    assert LOW in db.known_urls(pid)
    client.post(f"/profiles/{pid}/schedule", data={**form, "min_score": 20})  # lowering: forget them
    assert LOW not in db.known_urls(pid)
    scheduler.run_search(pid, "manual")
    assert LOW in [j["url"] for j in db.list_jobs(pid)]  # now shown, scoring 30 >= 20
