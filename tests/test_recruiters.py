"""Job seeker / recruiter roles, job ads, the job board, applications and on-site matching."""

import pytest
from fastapi.testclient import TestClient

from jobfinder import auth, db, scheduler
from jobfinder.app import app
from tests.test_app import fake, mark_verified, signup, upload  # noqa: F401
from tests.test_notifications import smtp  # noqa: F401

PW = "correct horse battery"
AD = {
    "title": "Senior Python Engineer", "location": "London, UK", "work_mode": "hybrid", "employment": "full_time",
    "salary": "£80k", "skills": "Python, PostgreSQL, AWS",
    "description": "Build and run our payments APIs in Python on AWS. You'll own services end to end.",
}


@pytest.fixture(autouse=True)
def _limits():
    for lim in (auth.login_limiter, auth.signup_limiter, auth.reset_limiter, auth.verify_limiter):
        lim.reset_all()


def new_user(role):
    c = TestClient(app)
    c.__enter__()
    c.email = signup(c, role=role)
    mark_verified(c.email)
    c.uid = db.get_user_by_email(c.email)["id"]
    return c


@pytest.fixture()
def recruiter(fake):
    c = new_user("recruiter")
    yield c
    c.__exit__(None, None, None)


@pytest.fixture()
def seeker(fake):
    c = new_user("seeker")
    yield c
    c.__exit__(None, None, None)


def setup_company(c, name="Acme Payments"):
    r = c.post("/recruiter/company", data={"name": name, "website": "acme.example", "about": "We move money."},
               follow_redirects=False)
    assert r.status_code == 303


def post_ad(c, **over):
    r = c.post("/recruiter/ads", data={**AD, **over}, follow_redirects=False)
    assert r.status_code == 303, r.text
    return int(r.headers["location"].split("/")[3].split("?")[0])


# ------------------------------------------------------------------ first visit and sign-up

def test_first_visit_offers_the_two_roles():
    with TestClient(app) as c:
        page = c.get("/").text
        assert "I'm looking for a job" in page and "I'm hiring" in page
        assert 'href="/signup?role=seeker"' in page and 'href="/signup?role=recruiter"' in page
        # Sign-up without choosing a role goes back to the choice.
        assert c.get("/signup", follow_redirects=False).headers["location"] == "/"
        assert c.post("/signup", data={"email": "x@y.co", "password": PW}, follow_redirects=False).headers["location"] == "/"
        assert "Recruiter account" in c.get("/signup?role=recruiter").text
        assert "Job seeker account" in c.get("/signup?role=seeker").text


def test_roles_land_on_their_own_home(recruiter, seeker):
    assert db.get_user(recruiter.uid)["role"] == "recruiter"
    assert recruiter.get("/", follow_redirects=False).headers["location"] == "/recruiter"
    assert "Add company profile" in recruiter.get("/recruiter").text
    assert "Upload your CV" in seeker.get("/").text


def test_roles_cant_use_each_others_pages(recruiter, seeker):
    assert recruiter.get("/profiles/1", follow_redirects=False).headers["location"] == "/"
    assert recruiter.post("/profiles", files={"cv": ("cv.txt", b"x" * 100)}, follow_redirects=False).headers["location"] == "/"
    assert recruiter.get("/applications", follow_redirects=False).headers["location"] == "/"
    assert seeker.get("/recruiter", follow_redirects=False).headers["location"] == "/"
    assert seeker.post("/recruiter/ads", data=AD, follow_redirects=False).headers["location"] == "/"


# ------------------------------------------------------------------ recruiters and ads

def test_company_profile_required_before_posting(recruiter):
    assert recruiter.get("/recruiter/ads/new", follow_redirects=False).headers["location"] == "/recruiter/company"
    assert "Enter your company" in recruiter.post("/recruiter/company", data={"name": ""}).text
    assert "valid website" in recruiter.post("/recruiter/company", data={"name": "Acme", "website": "javascript:alert(1)"}).text
    setup_company(recruiter)
    assert db.get_company(recruiter.uid)["website"] == "https://acme.example"
    assert "Post a job" in recruiter.get("/recruiter/ads/new").text


def test_post_edit_close_delete_ad(recruiter):
    setup_company(recruiter)
    assert "at least 30 characters" in recruiter.post("/recruiter/ads", data={**AD, "description": "short"}).text
    ad_id = post_ad(recruiter)
    ad = db.get_ad(ad_id)
    assert ad["skills"] == ["Python", "PostgreSQL", "AWS"] and ad["company"] == "Acme Payments"
    with TestClient(app) as anon:  # public board, no login needed
        assert "Senior Python Engineer" in anon.get("/jobs").text
        assert "Senior Python Engineer" in anon.get("/jobs?q=postgresql&mode=hybrid").text
        assert "Senior Python Engineer" not in anon.get("/jobs?q=kotlin").text
        assert "Sign up to apply" in anon.get(f"/jobs/{ad_id}").text
    recruiter.post(f"/recruiter/ads/{ad_id}/edit", data={**AD, "title": "Staff Python Engineer"})
    assert db.get_ad(ad_id)["title"] == "Staff Python Engineer"
    recruiter.post(f"/recruiter/ads/{ad_id}/status", data={"status": "closed"})
    with TestClient(app) as anon:
        assert anon.get(f"/jobs/{ad_id}").status_code == 404
        assert "Staff Python Engineer" not in anon.get("/jobs").text
    assert recruiter.get(f"/jobs/{ad_id}").status_code == 200  # the owner can still see it
    recruiter.post(f"/recruiter/ads/{ad_id}/delete")
    assert db.get_ad(ad_id) is None


def test_recruiters_only_manage_their_own_ads(recruiter):
    setup_company(recruiter)
    ad_id = post_ad(recruiter)
    other = new_user("recruiter")
    setup_company(other, "Other Co")
    for path in (f"/recruiter/ads/{ad_id}", f"/recruiter/ads/{ad_id}/edit"):
        assert other.get(path).status_code == 404
    assert other.post(f"/recruiter/ads/{ad_id}/delete").status_code == 404
    assert other.post(f"/recruiter/ads/{ad_id}/status", data={"status": "closed"}).status_code == 404
    assert db.get_ad(ad_id)["status"] == "open"


def test_unverified_recruiter_cannot_post(smtp):
    with TestClient(app, base_url="https://testserver") as c:
        signup(c, role="recruiter")
        setup_company(c)
        r = c.post("/recruiter/ads", data=AD, follow_redirects=False)
        assert "Confirm" in r.headers["location"]
        assert db.open_ads() == []


# ------------------------------------------------------------------ applying

def test_apply_and_review(recruiter, seeker, smtp):
    setup_company(recruiter)
    ad_id = post_ad(recruiter)
    # Seeker needs a CV profile first.
    assert "Upload your CV first" in seeker.get(f"/jobs/{ad_id}").text
    pid = upload(seeker)
    page = seeker.get(f"/jobs/{ad_id}").text
    assert "Send application" in page and seeker.email in page  # told what's shared
    r = seeker.post(f"/jobs/{ad_id}/apply", data={"profile_id": pid, "note": "I love payments."})
    assert "Application sent" in r.text
    assert "already applied" in seeker.post(f"/jobs/{ad_id}/apply", data={"profile_id": pid}).text
    # Recruiter is emailed and sees the applicant with their CV.
    assert any(m["Subject"] == "New application: Senior Python Engineer" and m["To"] == recruiter.email for m in smtp.sent)
    apps = db.ad_applications(ad_id)
    assert len(apps) == 1 and apps[0]["email"] == seeker.email and apps[0]["note"] == "I love payments."
    assert "Ada Lovelace" in recruiter.get(f"/recruiter/ads/{ad_id}").text
    detail = recruiter.get(f"/recruiter/applications/{apps[0]['id']}").text
    assert "Senior Python engineer with 8 years" in detail  # CV text
    # Status shows up for the seeker, in seeker-friendly words.
    assert ">Sent<" in seeker.get("/applications").text
    recruiter.post(f"/recruiter/applications/{apps[0]['id']}/status", data={"status": "rejected"})
    assert "Not selected" in seeker.get("/applications").text
    # The copy the recruiter received survives the seeker deleting their profile.
    seeker.post(f"/profiles/{pid}/delete")
    assert "Senior Python engineer with 8 years" in recruiter.get(f"/recruiter/applications/{apps[0]['id']}").text


def test_application_privacy(recruiter, seeker):
    setup_company(recruiter)
    ad_id = post_ad(recruiter)
    pid = upload(seeker)
    seeker.post(f"/jobs/{ad_id}/apply", data={"profile_id": pid})
    app_id = db.ad_applications(ad_id)[0]["id"]
    other = new_user("recruiter")
    assert other.get(f"/recruiter/applications/{app_id}").status_code == 404
    assert other.post(f"/recruiter/applications/{app_id}/status", data={"status": "shortlisted"}).status_code == 404
    # Seekers can't apply with someone else's CV.
    thief = new_user("seeker")
    assert thief.post(f"/jobs/{ad_id}/apply", data={"profile_id": pid}).status_code == 404
    # Recruiters can't apply.
    assert recruiter.post(f"/jobs/{ad_id}/apply", data={"profile_id": pid}, follow_redirects=False).headers["location"] == "/"


def test_cannot_apply_to_closed_ad(recruiter, seeker):
    setup_company(recruiter)
    ad_id = post_ad(recruiter)
    pid = upload(seeker)
    recruiter.post(f"/recruiter/ads/{ad_id}/status", data={"status": "closed"})
    assert seeker.post(f"/jobs/{ad_id}/apply", data={"profile_id": pid}).status_code == 404


def test_deleting_recruiter_removes_ads(recruiter):
    setup_company(recruiter)
    ad_id = post_ad(recruiter)
    recruiter.post("/account/delete", data={"password": PW})
    assert db.get_ad(ad_id) is None


# ------------------------------------------------------------------ AI matching against site ads

def test_search_includes_matching_site_ads(recruiter, seeker, smtp, monkeypatch):
    setup_company(recruiter)
    good = post_ad(recruiter)
    post_ad(recruiter, title="Kotlin Developer", skills="Kotlin, Android")
    pid = upload(seeker)
    scheduler.run_search(pid, "manual")
    jobs = db.list_jobs(pid)
    site = [j for j in jobs if j["source"] == "Posted on JobFinder"]
    # The Python ad scores 90; the Kotlin one (20) is under the 50 minimum; the bogus id is ignored.
    assert [j["url"] for j in site] == [f"/jobs/{good}"]
    assert site[0]["company"] == "Acme Payments"
    # Web results still come through too.
    assert any(j["url"].startswith("https://") for j in jobs)
    # Next run doesn't re-score ads already seen.
    scheduler.run_search(pid, "manual")
    assert len([j for j in db.list_jobs(pid) if j["source"] == "Posted on JobFinder"]) == 1
    # In the email digest the site link is made absolute.
    from jobfinder import notifier
    msg = notifier.build_digest("Me", pid, "a@b.co", site)
    assert f"https://jobfinder.test/jobs/{good}" in msg.get_body(("plain",)).get_content()


def test_old_database_users_become_seekers(tmp_path, monkeypatch):
    import sqlite3
    from tests.test_notifications import FIRST_RELEASE_SCHEMA
    path = tmp_path / "old.db"
    con = sqlite3.connect(path)
    con.executescript(FIRST_RELEASE_SCHEMA)
    con.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT, password_hash TEXT, created_at TEXT)")
    con.execute("INSERT INTO users VALUES (1, 'old@example.com', 'h', 'x')")
    con.commit(); con.close()
    monkeypatch.setattr(db, "DB_PATH", str(path))
    db.init_db()
    assert db.get_user(1)["role"] == "seeker"
