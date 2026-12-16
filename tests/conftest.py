import pytest


@pytest.fixture(autouse=True)
def _no_leftover_job_ads():
    """Tests share one database; job ads from one test would otherwise be matched in the next."""
    from jobfinder import db
    try:
        with db.connect() as c:
            c.execute("DELETE FROM ads")
    except Exception:
        pass  # database not created yet
    yield


@pytest.fixture(autouse=True)
def _moderation_inline(monkeypatch):
    """Run the automatic ad check inline, so a test sees its result straight after posting."""
    from jobfinder import moderation
    monkeypatch.setattr(moderation, "check_ad_async", moderation.check_ad)
