"""PyGym AI for your computer: a local website for the 90-day course.

Run it with:

    python web/server.py

and it opens http://127.0.0.1:8765 in your browser. It needs Python 3.10+
and nothing else: lessons come from the Android app's curriculum.json, and
your code runs in your own Python through the same runner the app uses.

The server only listens on 127.0.0.1, and only pages it served itself can
run code (each run must carry a secret token that is written into the page).
"""
from __future__ import annotations

import argparse
import json
import os
import secrets
import shutil
import subprocess
import sys
import threading
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STATIC = Path(__file__).resolve().parent / "static"
CURRICULUM = ROOT / "app" / "src" / "main" / "assets" / "curriculum.json"
RUNNER_DIR = ROOT / "app" / "src" / "main" / "python"
SANDBOX = Path.home() / ".pygym" / "sandbox"

# Python's own limit inside the runner; the process is killed a bit later in
# case the code is stuck somewhere the runner can't interrupt (time.sleep, I/O).
CODE_TIME_LIMIT = 30
PROCESS_TIME_LIMIT = CODE_TIME_LIMIT + 10
MAX_BODY = 1_000_000

TOKEN = secrets.token_urlsafe(24)

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
}

# Runs in a fresh Python process for every click of Run: loads the app's
# runner, raises its time limit for a desktop, and prints the JSON result.
BOOTSTRAP = f"""
import json, sys
sys.path.insert(0, {str(RUNNER_DIR)!r})
import pygym_runner
pygym_runner.TIME_LIMIT_SECONDS = {CODE_TIME_LIMIT}
req = json.loads(sys.stdin.read())
result = pygym_runner.run(req["code"], req.get("stdin", ""), req.get("check", ""), {str(SANDBOX)!r})
sys.__stdout__.write("\\n@@PYGYM_RESULT@@" + result)
"""


def run_code(code: str, stdin_text: str, check: str) -> dict:
    SANDBOX.mkdir(parents=True, exist_ok=True)
    payload = json.dumps({"code": code, "stdin": stdin_text, "check": check})
    env = dict(os.environ, PYTHONIOENCODING="utf-8", PYTHONDONTWRITEBYTECODE="1")
    try:
        proc = subprocess.run(
            [sys.executable, "-c", BOOTSTRAP],
            input=payload,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=PROCESS_TIME_LIMIT,
            cwd=SANDBOX,
            env=env,
        )
    except subprocess.TimeoutExpired:
        return {
            "output": "",
            "error": f"Stopped after {PROCESS_TIME_LIMIT} seconds. Is the program waiting or stuck?",
            "passed": False if check else None,
            "check_message": "The run timed out." if check else "",
            "seconds": PROCESS_TIME_LIMIT,
        }
    marker = "@@PYGYM_RESULT@@"
    if marker in proc.stdout:
        return json.loads(proc.stdout.rsplit(marker, 1)[1])
    # The process died before the runner could report (e.g. os._exit, a crash).
    text = (proc.stdout + proc.stderr).strip()
    return {
        "output": text[-20000:],
        "error": f"Python exited unexpectedly (exit code {proc.returncode}).",
        "passed": False if check else None,
        "check_message": "The program ended before the check could run." if check else "",
        "seconds": 0,
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "PyGym"

    def log_message(self, fmt, *args):  # keep the terminal quiet
        pass

    def _host_ok(self) -> bool:
        # Refuse requests addressed to any other host name (DNS rebinding).
        port = self.server.server_address[1]
        allowed = {f"127.0.0.1:{port}", f"localhost:{port}"}
        return self.headers.get("Host", "") in allowed

    def _send(self, status, body: bytes, content_type: str):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, status, obj):
        self._send(status, json.dumps(obj).encode("utf-8"), CONTENT_TYPES[".json"])

    def do_GET(self):
        if not self._host_ok():
            return self._send(HTTPStatus.FORBIDDEN, b"Forbidden", "text/plain")
        path = self.path.split("?", 1)[0]
        if path == "/api/curriculum":
            return self._send(HTTPStatus.OK, CURRICULUM.read_bytes(), CONTENT_TYPES[".json"])
        if path in ("/", "/index.html"):
            html = (STATIC / "index.html").read_text(encoding="utf-8")
            html = html.replace("__PYGYM_TOKEN__", TOKEN)
            return self._send(HTTPStatus.OK, html.encode("utf-8"), CONTENT_TYPES[".html"])
        name = path.lstrip("/")
        target = (STATIC / name).resolve()
        if STATIC in target.parents and target.is_file() and target.suffix in CONTENT_TYPES:
            return self._send(HTTPStatus.OK, target.read_bytes(), CONTENT_TYPES[target.suffix])
        self._send(HTTPStatus.NOT_FOUND, b"Not found", "text/plain")

    def do_POST(self):
        if not self._host_ok() or self.headers.get("X-PyGym-Token") != TOKEN:
            return self._json(HTTPStatus.FORBIDDEN, {"error": "forbidden"})
        if self.path != "/api/run":
            return self._json(HTTPStatus.NOT_FOUND, {"error": "not found"})
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return self._json(HTTPStatus.BAD_REQUEST, {"error": "bad request"})
        try:
            req = json.loads(self.rfile.read(length))
            result = run_code(str(req.get("code", "")), str(req.get("stdin", "")), str(req.get("check", "")))
        except (ValueError, KeyError) as exc:
            return self._json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
        self._json(HTTPStatus.OK, result)


def open_browser(url: str) -> None:
    # Termux on Android has no desktop browser for the webbrowser module,
    # but its termux-open-url command opens the phone's default browser.
    if "com.termux" in os.environ.get("PREFIX", "") and shutil.which("termux-open-url"):
        subprocess.run(["termux-open-url", url], check=False)
    elif not webbrowser.open(url):
        print(f"Open {url} in your browser.")


def main():
    parser = argparse.ArgumentParser(description="PyGym AI local website")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--no-browser", action="store_true", help="don't open a browser tab")
    args = parser.parse_args()

    if not CURRICULUM.exists():
        sys.exit(f"Lessons not found at {CURRICULUM}. Run: python content/build.py")

    server = None
    for port in range(args.port, args.port + 20):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    if server is None:
        sys.exit(f"No free port between {args.port} and {args.port + 19}.")

    url = f"http://127.0.0.1:{server.server_address[1]}/"
    print(f"PyGym AI is running at {url}")
    print(f"Your code runs with {sys.executable} (Python {sys.version.split()[0]})")
    print(f"Files your programs create go to {SANDBOX}")
    print("Press Ctrl+C to stop.")
    if not args.no_browser:
        threading.Timer(0.5, open_browser, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
