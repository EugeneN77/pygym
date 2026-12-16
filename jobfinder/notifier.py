"""Email digests of new job matches, sent over SMTP.

Configure with environment variables:

    SMTP_HOST        e.g. smtp.gmail.com (required to enable email)
    SMTP_PORT        default 587 (use 465 for implicit TLS)
    SMTP_USER        login user, if the server needs one
    SMTP_PASSWORD    login password / app password
    SMTP_FROM        From address, default SMTP_USER
    SMTP_SECURITY    'starttls' (default), 'ssl', or 'none'
    APP_BASE_URL     public URL of this site, used for links in emails (default http://127.0.0.1:8000)
"""

from __future__ import annotations

import html
import logging
import os
import re
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, make_msgid
from typing import Any

from . import db

log = logging.getLogger("jobfinder.notifier")

MAX_JOBS_IN_EMAIL = 25
EMAIL_RE = re.compile(r"^[^@\s,;<>\"]+@[^@\s,;<>\"]+\.[^@\s,;<>\"]+$")


class NotifyError(RuntimeError):
    pass


def valid_email(addr: str) -> bool:
    return bool(EMAIL_RE.match(addr or "")) and len(addr) <= 254


def is_configured() -> bool:
    return bool(os.environ.get("SMTP_HOST")) and bool(_from_addr())


def _from_addr() -> str:
    return os.environ.get("SMTP_FROM") or os.environ.get("SMTP_USER", "")


def base_url() -> str:
    return os.environ.get("APP_BASE_URL", "http://127.0.0.1:8000").rstrip("/")


def _clean_header(text: str) -> str:
    return re.sub(r"[\r\n]+", " ", text).strip()[:150]


def _abs(url: str) -> str:
    """Jobs posted on this site are stored with a site-relative link."""
    return url if url.startswith(("http://", "https://")) else base_url() + url


def build_digest(profile_name: str, profile_id: int, to_addr: str, jobs: list[dict[str, Any]]) -> EmailMessage:
    jobs = [{**j, "url": _abs(j["url"])} for j in jobs]
    shown = jobs[:MAX_JOBS_IN_EMAIL]
    more = len(jobs) - len(shown)
    link = f"{base_url()}/profiles/{profile_id}#jobs"
    n = len(jobs)
    subject = _clean_header(f"{n} new job match{'es' if n != 1 else ''} for {profile_name}")

    # Plain-text part
    lines = [f"JobFinder found {n} new job{'s' if n != 1 else ''} for \"{profile_name}\".", ""]
    for j in shown:
        where = " · ".join(x for x in (j["company"], j["location"]) if x)
        lines += [f"[{j['match_score']}] {j['title']}" + (f" — {where}" if where else ""), f"    {j['url']}"]
        if j.get("match_reason"):
            lines.append(f"    {j['match_reason']}")
        lines.append("")
    if more > 0:
        lines.append(f"…and {more} more.")
    lines += [f"See all matches and manage your schedule: {link}", ""]
    text = "\n".join(lines)

    # HTML part (everything from the web is escaped)
    e = html.escape
    rows = []
    for j in shown:
        where = " · ".join(e(x) for x in (j["company"], j["location"], j.get("source", "")) if x)
        skills = ", ".join(e(s) for s in j.get("matched_skills", [])[:8])
        rows.append(
            f'<tr><td style="width:40px;padding:12px 12px 12px 0;vertical-align:top;font:700 16px sans-serif;'
            f'color:{"#1e6b34" if j["match_score"] >= 75 else "#8a6d10" if j["match_score"] >= 50 else "#6b7385"}">'
            f'{int(j["match_score"])}</td>'
            f'<td style="padding:12px 0;font:14px/1.45 sans-serif;color:#1c2230;border-bottom:1px solid #e3e6ec">'
            f'<a href="{e(j["url"], quote=True)}" style="font-weight:600;color:#2f5bea">{e(j["title"])}</a><br>'
            f'<span style="color:#6b7385">{where}</span><br>'
            f'{e(j.get("match_reason", ""))}'
            + (f'<br><span style="color:#1e6b34;font-size:12.5px">Matches: {skills}</span>' if skills else "")
            + "</td></tr>"
        )
    more_html = f'<p style="font:14px sans-serif;color:#6b7385">…and {more} more.</p>' if more > 0 else ""
    body_html = f"""<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f6f7f9">
<div style="max-width:640px;margin:0 auto;background:#fff;border:1px solid #e3e6ec;border-radius:10px;padding:24px">
<h1 style="font:700 20px sans-serif;color:#1c2230;margin:0 0 4px">{n} new job match{'es' if n != 1 else ''}</h1>
<p style="font:14px sans-serif;color:#6b7385;margin:0 0 12px">for {e(profile_name)}</p>
<table style="border-collapse:collapse;width:100%">{''.join(rows)}</table>
{more_html}
<p style="margin:20px 0 0"><a href="{e(link, quote=True)}" style="display:inline-block;background:#2f5bea;color:#fff;
padding:10px 16px;border-radius:6px;font:600 14px sans-serif;text-decoration:none">See all matches</a></p>
<p style="font:12px sans-serif;color:#98a0b3;margin-top:20px">You get this email because notifications are on for
this JobFinder profile. Turn them off on the profile page.</p>
</div></body></html>"""

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = formataddr(("JobFinder", _from_addr()))
    msg["To"] = to_addr
    msg["Message-ID"] = make_msgid(domain=_from_addr().split("@")[-1] or None)
    msg.set_content(text)
    msg.add_alternative(body_html, subtype="html")
    return msg


def send(msg: EmailMessage) -> None:
    if not is_configured():
        raise NotifyError("Email is not configured on the server (set SMTP_HOST and SMTP_FROM).")
    host = os.environ["SMTP_HOST"]
    security = os.environ.get("SMTP_SECURITY", "starttls").lower()
    port = int(os.environ.get("SMTP_PORT") or (465 if security == "ssl" else 587))
    user, password = os.environ.get("SMTP_USER"), os.environ.get("SMTP_PASSWORD")
    ctx = ssl.create_default_context()
    try:
        if security == "ssl":
            server: smtplib.SMTP = smtplib.SMTP_SSL(host, port, timeout=30, context=ctx)
        else:
            server = smtplib.SMTP(host, port, timeout=30)
        with server:
            if security == "starttls":
                server.starttls(context=ctx)
            if user and password:
                server.login(user, password)
            server.send_message(msg)
    except (smtplib.SMTPException, OSError) as e:
        raise NotifyError(f"Could not send email: {e}") from e


def notify_new_matches(profile_id: int, run_id: int | None = None) -> int:
    """Email this profile's not-yet-emailed new jobs, if notifications are on. Returns the number emailed."""
    sched = db.get_schedule(profile_id)
    p = db.get_profile(profile_id)
    if not sched or not p or not sched["notify_enabled"] or not valid_email(sched["notify_email"]):
        return 0
    jobs = db.unnotified_jobs(profile_id)
    if not jobs:
        return 0
    if not db.is_email_verified(p["user_id"], sched["notify_email"]):
        # Never email an address its owner hasn't confirmed. Jobs stay queued until they do.
        if run_id:
            db.set_run_notify_status(run_id, "email not sent: address not confirmed yet")
        return 0
    try:
        send(build_digest(p["name"], profile_id, sched["notify_email"], jobs))
    except NotifyError as e:
        log.warning("profile %s: %s", profile_id, e)
        if run_id:
            db.set_run_notify_status(run_id, f"email failed: {e}")
        return 0  # jobs stay un-notified and are retried after the next search
    db.mark_notified([j["id"] for j in jobs])
    if run_id:
        db.set_run_notify_status(run_id, f"emailed {len(jobs)} job{'s' if len(jobs) != 1 else ''}")
    log.info("profile %s: emailed %s jobs", profile_id, len(jobs))
    return len(jobs)


def send_test(profile_id: int) -> None:
    sched = db.get_schedule(profile_id)
    p = db.get_profile(profile_id)
    if not sched or not p:
        raise NotifyError("Profile not found.")
    if not valid_email(sched["notify_email"]):
        raise NotifyError("Save a valid email address first.")
    if not db.is_email_verified(p["user_id"], sched["notify_email"]):
        raise NotifyError("Confirm this email address first: use the link we emailed to it.")
    sample = db.list_jobs(profile_id)[:3] or [{
        "url": base_url(), "title": "Example: Senior Backend Engineer", "company": "Example Co",
        "location": "Remote", "source": "", "match_score": 85,
        "match_reason": "This is a test email. Real digests list your new matches here.",
        "matched_skills": [], "missing_skills": [],
    }]
    msg = build_digest(p["name"], profile_id, sched["notify_email"], sample)
    msg.replace_header("Subject", _clean_header(f"[Test] JobFinder notifications for {p['name']}"))
    send(msg)


def send_password_reset(to_addr: str, token: str, minutes: int) -> None:
    link = f"{base_url()}/reset?token={token}"
    msg = EmailMessage()
    msg["Subject"] = "Reset your JobFinder password"
    msg["From"] = formataddr(("JobFinder", _from_addr()))
    msg["To"] = to_addr
    msg["Message-ID"] = make_msgid(domain=_from_addr().split("@")[-1] or None)
    msg.set_content(
        "Someone (hopefully you) asked to reset the password for this JobFinder account.\n\n"
        f"Choose a new password here (the link works once, for {minutes} minutes):\n{link}\n\n"
        "If you didn't ask for this, ignore this email; your password won't change.\n"
    )
    e = html.escape
    msg.add_alternative(
        f"""<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f6f7f9">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e3e6ec;border-radius:10px;padding:24px;
font:14px/1.5 sans-serif;color:#1c2230">
<h1 style="font:700 20px sans-serif;margin:0 0 12px">Reset your password</h1>
<p>Someone (hopefully you) asked to reset the password for this JobFinder account.</p>
<p><a href="{e(link, quote=True)}" style="display:inline-block;background:#2f5bea;color:#fff;padding:10px 16px;
border-radius:6px;font-weight:600;text-decoration:none">Choose a new password</a></p>
<p style="color:#6b7385">The link works once, for {minutes} minutes. If you didn't ask for this, ignore this email;
your password won't change.</p></div></body></html>""",
        subtype="html",
    )
    send(msg)


def send_verification(to_addr: str, token: str, hours: int, for_signup: bool) -> None:
    link = f"{base_url()}/verify?token={token}"
    if for_signup:
        subject = "Confirm your email for JobFinder"
        intro = "Thanks for signing up for JobFinder. Please confirm this is your email address."
    else:
        subject = "Confirm this address for JobFinder job alerts"
        intro = ("A JobFinder user asked to send job-match alerts to this address. "
                 "Confirm only if you want to receive them.")
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = formataddr(("JobFinder", _from_addr()))
    msg["To"] = to_addr
    msg["Message-ID"] = make_msgid(domain=_from_addr().split("@")[-1] or None)
    msg.set_content(
        f"{intro}\n\nConfirm here (the link works for {hours} hours):\n{link}\n\n"
        "If this wasn't you, ignore this email and nothing will be sent to this address.\n"
    )
    e = html.escape
    msg.add_alternative(
        f"""<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f6f7f9">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e3e6ec;border-radius:10px;padding:24px;
font:14px/1.5 sans-serif;color:#1c2230">
<h1 style="font:700 20px sans-serif;margin:0 0 12px">{e(subject)}</h1>
<p>{e(intro)}</p>
<p><a href="{e(link, quote=True)}" style="display:inline-block;background:#2f5bea;color:#fff;padding:10px 16px;
border-radius:6px;font-weight:600;text-decoration:none">Confirm email address</a></p>
<p style="color:#6b7385">The link works for {hours} hours. If this wasn't you, ignore this email and nothing
will be sent to this address.</p></div></body></html>""",
        subtype="html",
    )
    send(msg)


def send_new_application(to_addr: str, ad: dict[str, Any], applicant_name: str, app_id: int) -> None:
    link = f"{base_url()}/recruiter/applications/{app_id}"
    title = _clean_header(ad["title"])
    msg = EmailMessage()
    msg["Subject"] = _clean_header(f"New application: {title}")
    msg["From"] = formataddr(("JobFinder", _from_addr()))
    msg["To"] = to_addr
    msg["Message-ID"] = make_msgid(domain=_from_addr().split("@")[-1] or None)
    msg.set_content(f"{applicant_name} applied to your job ad \"{ad['title']}\".\n\nReview the application: {link}\n")
    e = html.escape
    msg.add_alternative(
        f"""<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f6f7f9">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e3e6ec;border-radius:10px;padding:24px;
font:14px/1.5 sans-serif;color:#1c2230">
<h1 style="font:700 20px sans-serif;margin:0 0 12px">New application</h1>
<p><strong>{e(applicant_name)}</strong> applied to <strong>{e(ad['title'])}</strong>.</p>
<p><a href="{e(link, quote=True)}" style="display:inline-block;background:#2f5bea;color:#fff;padding:10px 16px;
border-radius:6px;font-weight:600;text-decoration:none">Review application</a></p></div></body></html>""",
        subtype="html",
    )
    send(msg)


def send_ad_decision(to_addr: str, ad: dict[str, Any], approved: bool, reason: str) -> None:
    link = f"{base_url()}/recruiter/ads/{ad['id']}"
    title = _clean_header(ad["title"])
    if approved:
        subject, text = f"Your job ad is live: {title}", f"Your job ad \"{ad['title']}\" was approved and is now on the job board."
    else:
        subject = f"Your job ad wasn't approved: {title}"
        text = (f"Your job ad \"{ad['title']}\" wasn't approved.\n\nReason from our moderators: {reason}\n\n"
                "You can edit the ad to fix this and it will be reviewed again.")
    msg = EmailMessage()
    msg["Subject"] = _clean_header(subject)
    msg["From"] = formataddr(("JobFinder", _from_addr()))
    msg["To"] = to_addr
    msg["Message-ID"] = make_msgid(domain=_from_addr().split("@")[-1] or None)
    msg.set_content(f"{text}\n\nManage the ad: {link}\n")
    e = html.escape
    msg.add_alternative(
        f"""<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f6f7f9">
<div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e3e6ec;border-radius:10px;padding:24px;
font:14px/1.5 sans-serif;color:#1c2230">
<h1 style="font:700 20px sans-serif;margin:0 0 12px">{e(subject)}</h1>
<p style="white-space:pre-line">{e(text)}</p>
<p><a href="{e(link, quote=True)}" style="display:inline-block;background:#2f5bea;color:#fff;padding:10px 16px;
border-radius:6px;font-weight:600;text-decoration:none">Manage the ad</a></p></div></body></html>""",
        subtype="html",
    )
    send(msg)
