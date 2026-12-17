"""Runs every runnable course item through pygym_runner the way the app does.

build_course.py checks each example in a fresh `python3` process. The app instead runs them
one after another in ONE interpreter, on a background thread, in a shared sandbox folder.
This test catches examples that break under those conditions (leaked state, cwd, stdout, ...).
"""
import json
import re
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "app/src/main/python"))
import pygym_runner as r  # noqa: E402

COURSE = json.loads((ROOT / "app/src/main/assets/course.json").read_text(encoding="utf-8"))


class Console:
    def __init__(self):
        self.out, self.err = [], []

    def write(self, text, is_error):
        (self.err if is_error else self.out).append(text)

    def readLine(self, prompt):  # noqa: N802 - name the app's Kotlin bridge uses
        return None


def norm(s):
    return "\n".join(line.rstrip() for line in s.strip().splitlines())


def run(code, workdir, filename="main.py"):
    console, result = Console(), {}
    t = threading.Thread(target=lambda: result.setdefault("ok", r.run(code, console, str(workdir), filename)))
    t.start()
    t.join(120)
    if t.is_alive():
        r.stop()
        t.join(10)
        return False, "".join(console.out), "TIMEOUT"
    return result.get("ok"), "".join(console.out), "".join(console.err)


def parts():
    for block in COURSE["blocks"]:
        for unit in block["units"]:
            for lesson in unit["lessons"]:
                yield lesson["id"], lesson
    for p in COURSE["projects"]:
        for i, step in enumerate(p["steps"]):
            yield f"{p['id']}#{i}", step


def test_all_course_code_runs_in_app_runner(tmp_path):
    sandbox = tmp_path / "sandbox"            # LessonScreen: one shared folder for inline runs
    challenges = tmp_path / "workspace/challenges"  # IDE: challenge files live here
    sandbox.mkdir(parents=True)
    challenges.mkdir(parents=True)
    failures, count = [], 0
    for pid, part in parts():
        for k, b in enumerate(part["blocks"]):
            if b["type"] == "code" and b["lang"] == "python" and b["mode"] == "run":
                count += 1
                ok, out, err = run(b["code"], sandbox)
                shown = out if ok else out + err
                if b["output"]:
                    if norm(out) != norm(b["output"]) and norm(shown) != norm(b["output"]):
                        failures.append(f"{pid} example {k}: got {shown[-300:]!r}")
                elif not ok:
                    failures.append(f"{pid} example {k} failed: {err[-300:]!r}")
        ch = part["challenge"]
        if ch and ch["expect"]:
            count += 1
            name = re.sub(r"[^A-Za-z0-9_-]", "_", pid) + ".py"
            ok, out, err = run(ch["solution"], challenges, name)
            # The IDE marks a challenge solved only if the run finishes and stdout matches.
            if not (ok and norm(out) == norm(ch["expect"])):
                failures.append(f"{pid} solution: ok={ok} out={out[-200:]!r} err={err[-300:]!r}")
    assert count > 600
    assert not failures, "\n".join(failures)
