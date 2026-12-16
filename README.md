# JobFinder

A job site for two kinds of users. On a first visit you choose **"I'm looking for a job"** or **"I'm hiring"**, then create an account of that type.

### Job seekers

1. **Create an account** and confirm the email address from the link we send.
2. **Upload a CV** (PDF, DOCX or TXT). Claude extracts a structured profile: skills, target job titles, seniority, years of experience, industries, languages and location. You can edit all of it.
3. **Set search preferences and a schedule**: location, work mode, extra keywords, optional list of sites to search only, minimum match score, and how often to search (every 12 hours, daily or weekly).
4. **AI search** covers two sources:
   - **Jobs posted on JobFinder** by recruiters, scored against your profile.
   - **Jobs on the web**: job boards, applicant-tracking sites like Greenhouse and Lever, and company career pages.
   Each match gets a 0-100 score, a one-line reason, and the skills you have and lack for it. A job is never shown twice.
5. **Email alerts** (optional): after each scheduled search, one email lists the new matches.
6. **Job board and applications**: browse jobs posted here and apply with one of your CV profiles plus an optional note. "My applications" shows each one's status: Sent, Shortlisted or Not selected.

### Recruiters

1. **Create a recruiter account** and confirm the email address.
2. **Add a company profile**: name, website, location and description. It's shown next to every job you post.
3. **Advertise jobs**: post, edit, close, reopen or delete job ads, up to 20 new ads a day. After a quick check (see [Job ad moderation](#job-ad-moderation)), ads appear on the public job board at `/jobs`, which anyone can browse without logging in, and are matched to job seekers whose skills fit.
4. **Review applicants**: each ad lists its applicants with their headline, skills and note, with skills the ad asks for highlighted. Open an application to read the full CV, then shortlist or reject. You get an email for each new application.

An application stores a copy of the CV and details the seeker sent. The recruiter keeps what they received even if the seeker later edits or deletes their profile. Seekers are told exactly what is shared, including their email address, before they apply.

## Job ad moderation

`jobfinder/moderation.py`, `jobfinder/routes_admin.py`

- **Every new or edited ad starts "in review"** and isn't on the job board, matched in searches or open to applications. The recruiter sees its status ("Checking…", "In review", "Live", "Not approved") on their dashboard and can preview it.
- **Claude checks each ad in the background**, usually within seconds. It looks for upfront fees and other scams, requests for bank or ID details, pushing applicants to WhatsApp, Telegram or personal email, discriminatory requirements, misleading pay or roles, and posts that aren't real jobs. Claude never rejects an ad; it only approves it or flags it for a person, with its reasons.
  - `MODERATION_MODE=auto` (default): ads Claude approves go live at once; flagged ads wait for a moderator.
  - `MODERATION_MODE=manual`: every ad waits for a moderator, with Claude's notes shown to help.
  - If the check fails (e.g. the API is down), the ad waits for a moderator. Checks interrupted by a restart are rerun by the scheduler.
- **Moderators** see a "Moderation" link with a count of waiting ads. The queue at `/admin` shows flagged, unchecked and reported ads. Each review page shows the ad, Claude's findings, any reports, and the recruiter's company and record. Moderators can approve, or reject with a reason the recruiter must be given. The recruiter is emailed either way. A rejected ad can't simply be reopened: the recruiter edits it, and the edit is checked again. Moderator pages return "not found" to everyone else.
- **Appointing moderators** is only possible on the server, never through the website:
  ```bash
  python -m jobfinder.admin grant you@example.com    # the account must exist; any role
  python -m jobfinder.admin revoke you@example.com
  python -m jobfinder.admin list
  ```
- **Reports:** any signed-in, confirmed user can report a live ad (scam, asks for personal details, discriminatory, misleading, spam, offensive, other), once per ad. A reported ad shows in the moderation queue while it stays up; after 3 reports from different people it comes off the board until a moderator approves it again or dismisses the reports.
- **Upgrading:** ads posted before moderation existed stay live.

## Accounts and security

`jobfinder/auth.py`

- **Passwords** are stored as salted scrypt hashes, never in plain text. The minimum length is 10 characters.
- **Sessions** use a random token in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` when `APP_BASE_URL` is https). The server stores only a hash of the token. Sessions last 30 days, and users can sign out on all devices.
- **Email verification:** when the server can send email, a new account must confirm its address before it can upload a CV or run searches, since searches cost money. Match alerts only go to addresses the account has confirmed. The account email counts once confirmed; any other address gets its own confirmation link first. The link opens a page with a "Confirm" button rather than confirming on load, because mail scanners open links automatically. Links work for 24 hours. Confirmation emails are limited to 4 per hour per account and per recipient address, so no one can use the site to flood an inbox. If email isn't set up (e.g. local development), sign-up confirmation is skipped.
- **Password reset** emails a one-time link that expires after one hour. Changing or resetting a password signs out every other session. This needs email set up (see below).
- **Ownership and roles:** every CV profile, job ad and application belongs to one account. Requests for someone else's get the same "not found" as something that doesn't exist. Job seeker pages are closed to recruiters and vice versa; the role is chosen at sign-up and can't be changed.
- **Brute-force limits:** 8 failed logins per email or IP in 15 minutes, 10 sign-ups per IP per hour, 5 reset emails per email or IP per hour, and 4 confirmation emails per account or address per hour. The counters live in memory per process.
- **Cross-site requests:** form posts whose `Origin`/`Referer` is another site are rejected. There are also clickjacking and content-sniffing headers.
- **Account deletion** removes the account together with its CVs, profiles, schedules and jobs.
- **Upgrading from an older version:** the first job-seeker account created takes over any profiles from before accounts existed. Existing accounts become job-seeker accounts.

## How the search works

`jobfinder/ai.py`

- **CV → profile**: one Claude call with a JSON-schema structured output.
- **Profile → jobs**: (1) a research call with Claude's server-side `web_search` tool, which runs several targeted queries and writes up its findings; (2) a structuring call that turns the findings into scored JSON.
- **Guards against made-up links**: a job is kept only if its URL actually came back in the web-search results. It is also dropped if it was already stored for this profile or scores below your minimum.
- **Remembering what's been seen**: every posting a profile has seen is remembered, both those shown and those that scored below the minimum. Results are always checked against the full list, so nothing appears twice and poor fits aren't scored again. Claude is also given the 100 most recent web links, so it doesn't spend searches re-finding them. The list of poor fits is cleared when the seeker edits their profile or lowers their minimum score, since either can turn a poor fit into a match.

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
| `MODERATION_MODE` | `auto` | `auto`: ads Claude finds no problem with go live at once; `manual`: a moderator approves every ad |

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
- **Changing the account email** isn't supported yet.
- **Moderation extras**: there's no appeal flow beyond editing a rejected ad, no way to ban a recruiter account (delete it in the database for now), and reports of other users or of applications aren't supported.
- **Paid or featured ads**: posting is free and there's no promoted placement or billing yet.
- **Recruiters searching candidates**: recruiters only see people who apply to their ads. Letting them search job seekers would need an opt-in "open to work" setting for privacy.
- **Cost**: each search makes two Claude calls plus up to 10 web searches; each new or edited job ad makes one small Claude call. Keep the schedule at daily or weekly for many users.
