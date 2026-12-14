#!/usr/bin/env python3
"""Builds app/src/main/assets/lessons.json from content/m*.py.

- Executes every example to capture its real output (unless an output override is given).
- Verifies "what does this print" quiz answers by executing the quiz code.
- Validates structure (answer indices, unique options, lesson counts).
"""
import importlib.util
import json
import pathlib
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
OUT = ROOT / "app/src/main/assets/lessons.json"
sys.path.insert(0, str(CONTENT))


def run(code):
    p = subprocess.run([sys.executable, "-I", "-c", code], capture_output=True, text=True, timeout=30,
                       cwd="/tmp", env={"PYTHONHASHSEED": "0", "PATH": "/usr/bin:/bin"})
    out = p.stdout
    if p.returncode != 0:
        lines = [l for l in p.stderr.strip().splitlines() if l.strip()]
        out += ("Traceback (most recent call last):\n  ...\n" + lines[-1]) if lines else ""
    return out.rstrip("\n"), p.returncode, p.stderr


def check_challenges(errors):
    """Every challenge's reference solution must pass its tests, and its starter must not."""
    sys.path.insert(0, str(ROOT / "app/src/main/python"))
    sys.path.insert(0, str(CONTENT))
    import runner
    from challenges import CHALLENGES
    out = []
    for i, c in enumerate(CHALLENGES, 1):
        tests = json.dumps(c["tests"])
        sol = json.loads(runner.grade(c["solution"], tests, 10.0, "/tmp"))
        if not sol["ok"]:
            errors.append(f"challenge '{c['title']}': solution fails: {sol}")
        if json.loads(runner.grade(c["starter"], tests, 10.0, "/tmp"))["ok"]:
            errors.append(f"challenge '{c['title']}': starter code already passes")
        out.append(dict(id=i, **c))
    return out


def main():
    modules, errors, jobs = [], [], []
    files = sorted(CONTENT.glob("m[0-9][0-9]_*.py"))
    lesson_id = 0
    for f in files:
        spec = importlib.util.spec_from_file_location(f.stem, f)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        m = dict(mod.MODULE)
        m["id"] = len(modules) + 1
        lessons = []
        for l in mod.LESSONS:
            lesson_id += 1
            where = f"{f.name} lesson {lesson_id} '{l['title']}'"
            if len(l["quiz"]) < 3:
                errors.append(f"{where}: needs >= 3 quiz questions")
            for qi, q in enumerate(l["quiz"]):
                if not 0 <= q["answer"] < len(q["options"]):
                    errors.append(f"{where} Q{qi+1}: answer index out of range")
                if len(set(q["options"])) != len(q["options"]):
                    errors.append(f"{where} Q{qi+1}: duplicate options")
                if q["check"]:
                    jobs.append(("quiz", where, qi, q))
            for ex in l["examples"]:
                ex["runnable"] = ex["output"] is None
                if ex["output"] is None:
                    jobs.append(("example", where, None, ex))
            lessons.append(dict(id=lesson_id, title=l["title"], summary=l["summary"],
                                level=l["level"] or m["level"], body=l["body"],
                                examples=l["examples"], quiz=l["quiz"]))
        m["lessons"] = lessons
        if len(lessons) != 15:
            errors.append(f"{f.name}: has {len(lessons)} lessons, expected 15")
        modules.append(m)

    def do(job):
        kind, where, qi, item = job
        out, rc, err = run(item["code"])
        if kind == "example":
            item["output"] = out
            if rc != 0 and not item.get("allow_error") and "raise" not in item["code"] and "Error" not in item["title"]:
                return f"{where}: example '{item['title']}' failed:\n{err}"
        else:
            expected = item["options"][item["answer"]]
            if out.strip() != expected.strip():
                return f"{where} Q{qi+1}: expected {expected!r} but code printed {out!r}"
        return None

    with ThreadPoolExecutor(8) as ex:
        errors += [e for e in ex.map(do, jobs) if e]

    challenges = check_challenges(errors)
    if lesson_id != 165:
        errors.append(f"expected 165 lessons, found {lesson_id}")
    if errors:
        print("\n".join(errors))
        print(f"\n{len(errors)} problem(s)")
        sys.exit(1)
    for m in modules:
        for l in m["lessons"]:
            for q in l["quiz"]:
                q.pop("check", None)
                if q["code"] is None:
                    q.pop("code")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(dict(modules=modules, challenges=challenges), ensure_ascii=False, indent=1))
    nq = sum(len(l["quiz"]) for m in modules for l in m["lessons"])
    ne = sum(len(l["examples"]) for m in modules for l in m["lessons"])
    print(f"OK: {len(modules)} modules, {lesson_id} lessons, {ne} examples, {nq} questions, {len(challenges)} challenges -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
