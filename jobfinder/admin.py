"""Server-side admin commands. Moderators can only be appointed here, never through the website.

    python -m jobfinder.admin grant you@example.com     # make an account a moderator
    python -m jobfinder.admin revoke you@example.com
    python -m jobfinder.admin list
"""

from __future__ import annotations

import argparse
import sys

from . import db


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m jobfinder.admin", description="Manage JobFinder moderators.")
    sub = parser.add_subparsers(dest="cmd", required=True)
    for name in ("grant", "revoke"):
        sub.add_parser(name).add_argument("email")
    sub.add_parser("list")
    args = parser.parse_args(argv)
    db.init_db()
    if args.cmd == "list":
        with db.connect() as c:
            rows = c.execute("SELECT email, role FROM users WHERE is_admin=1 ORDER BY email").fetchall()
        for r in rows:
            print(f"{r['email']} ({r['role']})")
        if not rows:
            print("No moderators yet. Add one with: python -m jobfinder.admin grant <email>")
        return 0
    user = db.get_user_by_email(args.email.strip().lower())
    if not user:
        print(f"No account with email {args.email}. They need to sign up first.", file=sys.stderr)
        return 1
    db.set_admin(user["id"], args.cmd == "grant")
    print(f"{user['email']} is {'now' if args.cmd == 'grant' else 'no longer'} a moderator.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
