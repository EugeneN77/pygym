"""Host CPython checks for the course and the execution harness.

Runs every starter (must fail) and every reference solution (must pass, extra
cases included) through runner.py, plus targeted harness behaviour checks.

    python3 -B tests/test_course.py

WARNING: this executes fixture code directly on the host. Review external
course contributions before running it, or run it in an isolated CI job.
"""

import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "app", "src", "main", "assets")
sys.path.insert(0, os.path.join(ASSETS, "runtime"))

import runner  # noqa: E402

with open(os.path.join(ASSETS, "course.json"), encoding="utf-8") as handle:
    COURSE = json.load(handle)
with open(os.path.join(ROOT, "tests", "solutions.json"), encoding="utf-8") as handle:
    SOLUTIONS = json.load(handle)
LESSONS = [lesson for topic in COURSE["topics"] for lesson in topic["lessons"]]


def request(lesson, files, debug=False):
    return {"files": files, "input": lesson["input"], "debug": debug,
            "expected": lesson["expected"], "checks": lesson["checks"]}


def passed(report, lesson):
    return (report["error"] is None and report["failedCheck"] is None
            and report["output"].rstrip("\n") == lesson["expected"])


class CourseShape(unittest.TestCase):
    def test_counts_and_levels(self):
        self.assertEqual(len(COURSE["topics"]), 8)
        self.assertTrue(all(len(t["lessons"]) == 3 for t in COURSE["topics"]))
        self.assertEqual([t["level"] for t in COURSE["topics"]], [0, 0, 0, 1, 1, 1, 2, 2])
        xp = sum(20 + 10 * t["level"] for t in COURSE["topics"] for _ in t["lessons"])
        self.assertEqual(xp, 690)

    def test_ids_translations_and_checks(self):
        ids = [lesson["id"] for lesson in LESSONS]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertIn("debug", ids)
        self.assertEqual(set(ids), set(SOLUTIONS))
        for index, lesson in enumerate(LESSONS):
            for key in ("title", "task", "hint"):
                self.assertTrue(lesson[key]["en"] and lesson[key]["es"], (lesson["id"], key))
            for key in ("main", "utils", "input", "expected"):
                self.assertIsInstance(lesson[key], str)
            self.assertEqual(len(lesson["checks"]), 0 if index < 2 else 1, lesson["id"])


class Lessons(unittest.TestCase):
    def test_starters_fail(self):
        for lesson in LESSONS:
            with self.subTest(lesson=lesson["id"]):
                files = {"main.py": lesson["main"], "utils.py": lesson["utils"]}
                self.assertFalse(passed(runner.run_request(request(lesson, files)), lesson))

    def test_solutions_pass_every_case(self):
        for lesson in LESSONS:
            with self.subTest(lesson=lesson["id"]):
                sol = SOLUTIONS[lesson["id"]]
                report = runner.run_request(request(lesson, {"main.py": sol["main"], "utils.py": sol["utils"]}))
                self.assertTrue(passed(report, lesson), report)
                self.assertEqual(report["checksPassed"], len(lesson["checks"]))

    def test_hard_coded_answer_fails_extra_case(self):
        lesson = next(l for l in LESSONS if l["id"] == "helper")
        files = {"main.py": "from utils import to_meters\nprint(to_meters(int(input())))",
                 "utils.py": "def to_meters(km):\n    return 3000"}
        report = runner.run_request(request(lesson, files))
        self.assertEqual(report["output"], "3000\n")
        self.assertEqual(report["failedCheck"],
                         {"input": "12", "expected": "12000", "output": "3000\n", "error": None})


class Harness(unittest.TestCase):
    def run_main(self, main, utils="", stdin="", debug=False):
        return runner.run_case({"main.py": main, "utils.py": utils}, stdin, debug)

    def test_syntax_error_location(self):
        error = self.run_main("if True\n    print(1)\n")["error"]
        self.assertEqual(error["type"], "SyntaxError")
        self.assertEqual((error["file"], error["line"]), ("main.py", 1))
        self.assertIn("expected ':'", error["message"])
        self.assertNotIn("gym_", error["traceback"])

    def test_runtime_error_in_utils(self):
        result = self.run_main("from utils import f\nf(0)\n", "def f(x):\n    y = 5\n    return y / x\n")
        error = result["error"]
        self.assertEqual((error["type"], error["file"], error["line"]), ("ZeroDivisionError", "utils.py", 3))
        self.assertEqual(result["variables"], {"x": "0", "y": "5"})
        self.assertIn('File "main.py", line 2', error["traceback"])

    def test_variables_skip_modules_functions_and_classes(self):
        result = self.run_main("import math\nclass A: pass\ndef f(): pass\nn = 3\ntext = 'x' * 200\n")
        self.assertEqual(set(result["variables"]), {"n", "text"})
        self.assertLessEqual(len(result["variables"]["text"]), runner.MAX_VALUE)

    def test_cross_file_trace(self):
        result = self.run_main("from utils import to_meters\nprint(to_meters(int(input())))",
                               "def to_meters(km):\n    return km * 1000", "3", debug=True)
        self.assertIn({"file": "utils.py", "line": 2, "scope": "to_meters", "after": False,
                       "variables": {"km": "3"}}, result["steps"])
        self.assertTrue(any(s["after"] and s["scope"] == "to_meters" for s in result["steps"]))
        self.assertFalse(result["truncated"])

    def test_trace_cap(self):
        result = self.run_main("for i in range(500):\n    pass\n", debug=True)
        self.assertEqual(len(result["steps"]), runner.MAX_EVENTS)
        self.assertTrue(result["truncated"])
        self.assertIsNone(result["error"])

    def test_output_limit_cannot_be_swallowed(self):
        result = self.run_main("try:\n    print('x' * 20000)\nexcept Exception:\n    print('hidden')\n")
        self.assertEqual(result["error"]["type"], "OutputLimit")
        self.assertEqual(len(result["output"]), runner.MAX_OUTPUT)

    def test_input_and_stderr_share_console(self):
        result = self.run_main("import sys\na = input()\nb = input()\nprint(a + b)\nprint('warn', file=sys.stderr)\n",
                               stdin="x\ny")
        self.assertEqual(result["output"], "xy\nwarn\n")
        self.assertEqual(self.run_main("input()\n")["error"]["type"], "EOFError")

    def test_cases_are_isolated(self):
        files = {"main.py": "import utils\nutils.n = getattr(utils, 'n', 0) + 1\nprint(utils.n)\n"
                            "with open('f.txt', 'a') as f:\n    f.write('x')\n"
                            "with open('f.txt') as f:\n    print(len(f.read()))\n", "utils.py": ""}
        for _ in range(2):
            self.assertEqual(runner.run_case(files, "", False)["output"], "1\n1\n")

    def test_system_exit(self):
        result = self.run_main("print('a')\nraise SystemExit\nprint('b')\n")
        self.assertEqual((result["output"], result["error"]), ("a\n", None))

    def test_run_json_round_trip(self):
        payload = json.dumps({"files": {"main.py": "print('é')", "utils.py": ""}, "input": "",
                              "debug": False, "expected": "é", "checks": []})
        report = json.loads(runner.run_json(payload))
        self.assertEqual(report["output"], "é\n")


if __name__ == "__main__":
    unittest.main(verbosity=1)
