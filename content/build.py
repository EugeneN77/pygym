"""Build app/src/main/assets/curriculum.json from the lesson files.

Every runnable example is executed (its output is stored so the app can show
it), every exercise solution must pass its check, and every starter must at
least compile. Run from the repo root:

    python3 content/build.py
"""
import json
import shutil
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(ROOT / "app/src/main/python"))

import pygym_runner  # noqa: E402
import _dsl  # noqa: E402
import block1, block2, block3  # noqa: E402,F401

VIDEO_URL = "https://youtu.be/XK7IjeTLam8"

BLOCKS = [
    {
        "id": 1,
        "title": "Core Language",
        "days": [1, 30],
        "videoTime": "1:30 - 3:00",
        "videoStart": 90,
        "focus": "Master the fundamentals without getting distracted by complex environments. Start by coding directly in your browser (here, in the app).",
        "topics": [
            "Basics: variables, data types, strings and f-strings",
            "Data structures: lists and dictionaries, the primary data formats for AI models",
            "Logic & flow: if statements, loops and functions",
            "Usability: modules and packages to leverage existing code",
            "Utilities: list comprehensions, file handling, slicing, numeric operations and try/except",
        ],
        "skip": "GUI/game development, building classes from scratch, decorators and generators",
        "outcome": "A program that reads data from a file, processes it, and handles bad inputs gracefully without crashing.",
    },
    {
        "id": 2,
        "title": "Python for AI",
        "days": [31, 60],
        "videoTime": "4:42 - 6:28",
        "videoStart": 282,
        "focus": "Shift from general programming to AI-specific workflows.",
        "topics": [
            "Model integration: using SDKs from providers like Anthropic to call model APIs",
            "Data management: JSON, structured outputs and Pydantic for validation",
            "Networking: HTTP/APIs and managing environment variables and secrets securely",
            "Reliability: retries for rate limits and API timeouts",
            "AI basics: embeddings to turn text into numbers for semantic search",
        ],
        "skip": "",
        "project": "Build a RAG (Retrieval-Augmented Generation) assistant that performs semantic search over your own documents.",
        "outcome": "A working chatbot that returns validated, structured data and a functional search tool.",
    },
    {
        "id": 3,
        "title": "Engineering Like a Pro",
        "days": [61, 90],
        "videoTime": "6:28 - 8:18",
        "videoStart": 388,
        "focus": "Transition from writing scripts to building production-ready applications.",
        "topics": [
            "Local setup: toolchains like uv for packages and environments",
            "Tooling: real IDEs (VS Code, PyCharm, Cursor) and Git/GitHub",
            "Intermediate Python: classes for reusable client wrappers, type hints",
            "Performance: asyncio for concurrent API requests",
            "Quality assurance: testing with pytest",
            "Deployment: turning the project into a web service with FastAPI",
        ],
        "skip": "",
        "project": "Build a fully deployed RAG assistant accessible via a public link, using async requests and thorough testing.",
        "outcome": "A professional-grade, deployed AI application with a clean repository and an easy-to-run setup command.",
    },
]


def run(code, stdin="", check=""):
    return json.loads(pygym_runner.run(code, stdin, check, WORK))


def main():
    global WORK
    WORK = tempfile.mkdtemp(prefix="pygym-build-")
    failures = []
    days = sorted(_dsl.DAYS, key=lambda d: d["day"])
    numbers = [d["day"] for d in days]
    assert numbers == list(range(1, 91)), f"Days must be 1..90, got {numbers}"

    for d in days:
        n = d["day"]
        d["block"] = 1 if n <= 30 else 2 if n <= 60 else 3
        for i, e in enumerate(d["examples"]):
            if not e["runnable"]:
                continue
            r = run(e["code"], e["stdin"])
            if r["error"]:
                failures.append(f"Day {n} example {i + 1} ({e['title']}):\n{r['error']}")
            e["output"] = r["output"]
        t = d["task"]
        try:
            compile(t["starter"], f"day{n}-starter", "exec")
        except SyntaxError as exc:
            failures.append(f"Day {n} starter does not compile: {exc}")
        r = run(t["solution"], t["stdin"], t["check"])
        if r["error"] or r["passed"] is not True:
            failures.append(f"Day {n} solution failed: {r['error'] or r['check_message']}\n{r['output']}")
        if t["check"]:
            r = run(t["starter"], t["stdin"], t["check"])
            if r["passed"]:
                failures.append(f"Day {n}: the starter already passes the check")
        for qi, quiz in enumerate(d["quiz"]):
            if len(set(quiz["options"])) != len(quiz["options"]):
                failures.append(f"Day {n} quiz {qi + 1} has duplicate options")

    shutil.rmtree(WORK, ignore_errors=True)
    if failures:
        print("\n\n".join(failures))
        print(f"\n{len(failures)} problem(s)")
        sys.exit(1)

    out = {"version": 1, "videoUrl": VIDEO_URL, "blocks": BLOCKS, "days": days}
    target = ROOT / "app/src/main/assets/curriculum.json"
    target.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    runnable = sum(e["runnable"] for d in days for e in d["examples"])
    print(f"OK: {len(days)} days, {runnable} runnable examples, "
          f"{sum(len(d['quiz']) for d in days)} quiz questions -> {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
