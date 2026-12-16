# JobFinder

A small web app for job hunting:

0. **Create an account** (email and password). Each person only ever sees their own CVs, profiles and jobs.
1. **Upload a CV** (PDF, DOCX or TXT). Claude reads it and extracts a structured profile: skills, target job titles, seniority, years of experience, industries, languages and location. You can edit any of it.
2. **Set search preferences and a schedule**: location, work mode (remote / hybrid / onsite), extra keywords, optional list of sites to restrict to, minimum match score, and how often to search (every 12 hours, daily or weekly at a set UTC time).
3. **AI search**: on schedule (or with "Search now") Claude uses web search across job boards (LinkedIn, Indeed, Glassdoor, Wellfound...), applicant-tracking sites (Greenhouse, Lever, Workday, Ashby) and company career pages to find open postings that fit the profile. Each posting gets a 0-100 match score, a one-line reason, and matched and missing skills.
4. **Review results**: new jobs are flagged; mark them saved, applied or dismissed. Postings already found are never reported twice.
5. **Email notifications** (optional, per profile): after each scheduled search that finds new matches, one summary email lists them, best match first, with links to the postings and back to the site. "Search now" runs don't send email, since you're already looking. A "Send test email" button checks the setup.

## Accounts and security

`jobfinder/auth.py`

- **Passwords** are stored as salted scrypt hashes, never in plain text. The minimum length is 10 characters.
- **Sessions** use a random token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when `APP_BASE_URL` is https). The server stores only a hash of the token. Sessions last 30 days, and users can sign out on all devices.
- **Password reset** emails a one-time link that expires after one hour. Changing or resetting a password signs out every other session. This needs email set up (see below).
- **Ownership:** every profile belongs to one account. Requests for someone else's profile get the same "not found" as a profile that doesn't exist.
- **Brute-force limits:** 8 failed logins per email or IP in 15 minutes, 10 sign-ups per IP per hour, and 5 reset emails per email or IP per hour. The counters live in memory per process.
- **Cross-site requests:** form posts whose `Origin`/`Referer` is another site are rejected. There are also clickjacking and content-sniffing headers.
- **Account deletion** removes the account together with its CVs, profiles, schedules and jobs.
- **Upgrading from a version without accounts:** the first account created takes over any existing profiles.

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
| `SMTP_HOST` | unset | mail server; email notifications are off until this and a From address are set |
| `SMTP_PORT` | `587` (`465` for ssl) | mail server port |
| `SMTP_SECURITY` | `starttls` | `starttls`, `ssl` or `none` |
| `SMTP_USER` / `SMTP_PASSWORD` | unset | login, if the server needs one |
| `SMTP_FROM` | `SMTP_USER` | From address on emails |
| `APP_BASE_URL` | `http://127.0.0.1:8000` | public address of the site, used for links in emails |

Any SMTP provider works. For example, with Gmail: `SMTP_HOST=smtp.gmail.com`, `SMTP_USER=you@gmail.com`, and `SMTP_PASSWORD` set to an [app password](https://support.google.com/accounts/answer/185833). For bigger volumes, use SendGrid, Mailgun, Postmark or Amazon SES, which all offer SMTP.

Run a single uvicorn worker, or set `JOBFINDER_DISABLE_SCHEDULER=1` on all but one, so scheduled searches don't run twice.

## Tests

```bash
pip install pytest
pytest -q
```

The tests use a fake Claude client, so they need no API key or network.

## Not built yet / next steps

- **HTTPS**: run it behind a reverse proxy with TLS (e.g. Caddy or nginx), and set `APP_BASE_URL` to the https address so cookies are marked `Secure`.
- **Email verification**: sign-up doesn't confirm that the person owns the email address, and the notification address can be changed to any address. Add a confirmation email before opening the site to the public.
- **Email address checks**: the notification address isn't confirmed by a verification email, so someone could enter another person's address. Add verification before opening the site to the public.
- **Cost**: each search makes two Claude calls plus up to 10 web searches. Keep the schedule at daily or weekly for many users.
