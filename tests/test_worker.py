"""Chromium integration test for the real Pyodide worker and host.js.

Serves app/src/main/assets/runtime (plus the Pyodide files that Gradle fetches
into app/build/generated/pyodide/assets/runtime) from a local HTTP server and
drives index.html exactly as the Android WebView does: gym.run / gym.take / gym.stop.

    ./gradlew :app:fetchPyodide
    python3 -m venv .venv && .venv/bin/python -m pip install playwright
    CHROMIUM=/path/to/chrome .venv/bin/python tests/test_worker.py

WARNING: executes course fixtures. Run untrusted contributions in isolated CI.
"""

import functools
import http.server
import json
import os
import shutil
import sys
import tempfile
import threading
import time
import unittest

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_RUNTIME = os.path.join(ROOT, "app", "src", "main", "assets", "runtime")
PYODIDE = os.path.join(ROOT, "app", "build", "generated", "pyodide", "assets", "runtime")

with open(os.path.join(ROOT, "app", "src", "main", "assets", "course.json"), encoding="utf-8") as f:
    LESSONS = [l for t in json.load(f)["topics"] for l in t["lessons"]]
with open(os.path.join(ROOT, "tests", "solutions.json"), encoding="utf-8") as f:
    SOLUTIONS = json.load(f)


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".wasm": "application/wasm", ".js": "text/javascript", ".py": "text/plain"}

    def log_message(self, *args):
        pass


class Worker(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not os.path.exists(os.path.join(PYODIDE, "pyodide.asm.wasm")):
            raise unittest.SkipTest("Run ./gradlew :app:fetchPyodide first")
        cls.dir = tempfile.mkdtemp()
        site = os.path.join(cls.dir, "runtime")
        shutil.copytree(PYODIDE, site)
        for name in os.listdir(APP_RUNTIME):
            shutil.copy(os.path.join(APP_RUNTIME, name), site)
        cls.server = http.server.ThreadingHTTPServer(
            ("127.0.0.1", 0), functools.partial(Handler, directory=cls.dir))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.pw = sync_playwright().start()
        cls.browser = cls.pw.chromium.launch(executable_path=os.environ.get("CHROMIUM") or None)
        cls.page = cls.browser.new_page()
        cls.errors = []
        cls.page.on("pageerror", lambda e: cls.errors.append(str(e)))
        cls.page.goto("http://127.0.0.1:%d/runtime/index.html" % cls.server.server_address[1])
        cls.counter = 0

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.pw.stop()
        cls.server.shutdown()
        shutil.rmtree(cls.dir, ignore_errors=True)

    def run_payload(self, payload, timeout=45, stop_after=None):
        Worker.counter += 1
        job = "job-%d" % Worker.counter
        self.page.evaluate("([id, p]) => gym.run(id, p)", [job, json.dumps(payload)])
        start = time.time()
        while time.time() - start < timeout:
            if stop_after is not None and time.time() - start > stop_after:
                self.page.evaluate("gym.stop()")
                stop_after = None
            raw = self.page.evaluate("id => gym.take(id)", job)
            if raw is not None:
                return json.loads(raw)
            time.sleep(0.08)
        self.fail("no result for " + job)

    def lesson_payload(self, lesson, files):
        return {"files": files, "input": lesson["input"], "debug": False,
                "expected": lesson["expected"], "checks": lesson["checks"]}

    def test_1_all_solutions_and_extra_cases(self):
        for lesson in LESSONS:
            with self.subTest(lesson=lesson["id"]):
                sol = SOLUTIONS[lesson["id"]]
                outcome = self.run_payload(self.lesson_payload(lesson, {"main.py": sol["main"], "utils.py": sol["utils"]}))
                self.assertEqual(outcome["status"], "ok", outcome)
                report = outcome["report"]
                self.assertIsNone(report["error"], report)
                self.assertIsNone(report["failedCheck"], report)
                self.assertEqual(report["output"].rstrip("\n"), lesson["expected"])

    def test_2_two_files_trace_and_failed_check(self):
        payload = {"files": {"main.py": "from utils import to_meters\nprint(to_meters(int(input())))",
                             "utils.py": "def to_meters(km):\n    return 3000"},
                   "input": "3", "debug": True, "expected": "3000", "checks": [{"input": "12", "expected": "12000"}]}
        report = self.run_payload(payload)["report"]
        self.assertEqual(report["failedCheck"]["output"], "3000\n")
        self.assertTrue(any(s["file"] == "utils.py" and s["scope"] == "to_meters" for s in report["steps"]))

    def test_3_syntax_error_and_input(self):
        report = self.run_payload({"files": {"main.py": "n = input()\nif n\n  print(n)", "utils.py": ""},
                                   "input": "x", "debug": False, "expected": None, "checks": []})["report"]
        self.assertEqual((report["error"]["type"], report["error"]["line"]), ("SyntaxError", 2))
        report = self.run_payload({"files": {"main.py": "print(input()[::-1])", "utils.py": ""},
                                   "input": "abc", "debug": False, "expected": None, "checks": []})["report"]
        self.assertEqual(report["output"], "cba\n")

    def test_4_infinite_loop_times_out_then_recovers(self):
        began = time.time()
        outcome = self.run_payload({"files": {"main.py": "while True:\n    pass", "utils.py": ""},
                                    "input": "", "debug": False, "expected": None, "checks": []})
        self.assertEqual(outcome["status"], "timeout")
        self.assertLess(time.time() - began, 40)
        outcome = self.run_payload({"files": {"main.py": "print(6 * 7)", "utils.py": ""},
                                    "input": "", "debug": False, "expected": "42", "checks": []})
        self.assertEqual(outcome["report"]["output"], "42\n")

    def test_5_stop(self):
        self.run_payload({"files": {"main.py": "print(1)", "utils.py": ""}, "input": "",
                          "debug": False, "expected": None, "checks": []})  # make sure a worker is warm
        outcome = self.run_payload({"files": {"main.py": "while True:\n    pass", "utils.py": ""},
                                    "input": "", "debug": False, "expected": None, "checks": []}, stop_after=1)
        self.assertEqual(outcome["status"], "stopped")
        self.assertEqual(self.errors, [])


if __name__ == "__main__":
    unittest.main(verbosity=2)
