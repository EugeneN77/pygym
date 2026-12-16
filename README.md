# JobFinder

A small web app for job hunting:

1. **Upload a CV** (PDF, DOCX or TXT). Claude reads it and extracts a structured profile: skills, target job titles, seniority, years of experience, industries, languages and location. You can edit any of it.
2. **Set search preferences and a schedule**: location, work mode (remote / hybrid / onsite), extra keywords, optional list of sites to restrict to, minimum match score, and how often to search (every 12 hours, daily or weekly at a set UTC time).
3. **AI search**: on schedule (or with "Search now") Claude uses web search across job boards (LinkedIn, Indeed, Glassdoor, Wellfound...), applicant-tracking sites (Greenhouse, Lever, Workday, Ashby) and company career pages to find open postings that fit the profile. Each posting gets a 0-100 match score, a one-line reason, and matched and missing skills.
4. **Review results**: new jobs are flagged; mark them saved, applied or dismissed. Postings already found are never reported twice.

## How the search works

`jobfinder/ai.py`

- **CV → profile**: one Claude call with a JSON-schema structured output.
- **Profile → jobs**: (1) a research call with Claude's server-side `web_search` tool, which runs several targeted queries and writes up its findings; (2) a structuring call that turns the findings into scored JSON.
- **Guards against made-up links**: a job is kept only if its URL actually came back in the web-search results. It is also dropped if it was already stored for this profile or scores below your minimum.

The scheduler (`jobfinder/scheduler.py`) is a background thread inside the web process. Every 30 seconds it checks for due searches. A profile can only have one search running at a time.

## Run it

```bash
pip install -r requirements.txt
export ANTHROPIC_API_KEY=...        # or: ant auth login
uvicorn jobfinder.app:app --reload
# open http://127.0.0.1:8000
```

Settings (environment variables):

| Variable | Default | Purpose |
|---|---|---|
| `JOBFINDER_DB` | `./jobfinder.db` | SQLite file |
| `JOBFINDER_DISABLE_SCHEDULER` | unset | set to `1` to turn off background searches (e.g. on extra web workers) |

Run a single uvicorn worker, or set `JOBFINDER_DISABLE_SCHEDULER=1` on all but one, so scheduled searches don't run twice.

## Tests

```bash
pip install pytest
pytest -q
```

The tests use a fake Claude client, so they need no API key or network.

## Not built yet / next steps

- **Accounts**: there's no login. Anyone who can reach the server can see every profile. Add authentication before putting it on the internet.
- **Notifications**: emailing a digest of new matches after each scheduled run would be the natural next step.
- **Cost**: each search makes two Claude calls plus up to 10 web searches. Keep the schedule at daily or weekly for many users.
