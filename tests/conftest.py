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
